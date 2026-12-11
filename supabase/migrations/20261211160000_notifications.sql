-- Email notices. Triggers put each notice in a private outbox; every minute a cron job asks the Edge Function
-- send-emails to deliver them. The function and the database share one secret, kept in Vault: the function
-- reads and marks the outbox through claim_outbox / finish_outbox with it, and holds no secret key.
--
-- Notices:
--   application_received  to the shelter, when someone applies for one of its pets;
--   application_decided   to the applicant, when the shelter accepts or turns down their application
--                          (only to an account with a confirmed email: anonymous visitors get none);
--   shelter_reviewed      to the shelter, when an admin approves, rejects, suspends or restores it;
--   shelter_waiting       to every admin, when a shelter waits for review.

create extension if not exists pg_net with schema extensions;

create table private.outbox (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('application_received', 'application_decided', 'shelter_reviewed', 'shelter_waiting')),
  to_email text not null,
  data jsonb not null default '{}',
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  attempts int not null default 0,
  last_error text
);
create index outbox_pending on private.outbox (created_at) where sent_at is null;

/** The email of a real account: confirmed, not anonymous, not banned. Null otherwise. */
create function private.email_of(p_user_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select u.email from auth.users u
  where u.id = p_user_id and not u.is_anonymous and u.email_confirmed_at is not null
    and (u.banned_until is null or u.banned_until < now())
$$;

create function private.notify(p_kind text, p_to text, p_data jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into private.outbox (kind, to_email, data) select p_kind, p_to, p_data where p_to is not null
$$;

-- ---------- Adoption applications ----------

create function private.on_application() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_pet public.pets;
  v_shelter public.shelters;
begin
  -- mark_spam turns an application down without telling the sender.
  if current_setting('app.quiet', true) = 'on' then return new; end if;
  select * into v_pet from public.pets where id = new.pet_id;
  select * into v_shelter from public.shelters where id = v_pet.shelter_id;

  if tg_op = 'INSERT' then
    perform private.notify('application_received', private.email_of(v_shelter.owner_id),
      jsonb_build_object('pet', v_pet.name, 'applicant', new.applicant_name, 'shelter', v_shelter.name));
  elsif new.status is distinct from old.status and new.status in ('accepted', 'rejected') and new.applicant_id is not null then
    perform private.notify('application_decided', private.email_of(new.applicant_id),
      jsonb_build_object('pet', v_pet.name, 'shelter', v_shelter.name, 'status', new.status,
        -- Turned down because the shelter chose another family for this pet.
        'adopted_by_other', new.status = 'rejected' and v_pet.status = 'adopted'));
  end if;
  return new;
end $$;

create trigger notify_application after insert or update of status on public.adoption_requests
  for each row execute function private.on_application();

create or replace function public.mark_spam(p_request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_request public.adoption_requests;
begin
  select * into v_request from public.adoption_requests where id = p_request_id;
  if not found or not public.owns_pet(v_request.pet_id) then raise exception 'not_allowed'; end if;
  perform set_config('app.quiet', 'on', true);
  update public.adoption_requests set status = 'rejected' where id = p_request_id and status = 'pending';
  if not found then raise exception 'already_decided'; end if;
  perform set_config('app.quiet', 'off', true);
  insert into public.reports (target_type, target_id, reason, reporter_id)
    values ('application', p_request_id, 'Spam: ' || v_request.applicant_name || ', ' || v_request.phone, (select auth.uid()));
end $$;

-- ---------- Shelters ----------

create function private.on_shelter() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'pending' and (tg_op = 'INSERT' or old.status is distinct from 'pending') then
    insert into private.outbox (kind, to_email, data)
      select 'shelter_waiting', u.email, jsonb_build_object('shelter', new.name, 'again', tg_op = 'UPDATE')
      from private.admins a join auth.users u on u.id = a.user_id where u.email is not null;
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    perform private.notify('shelter_reviewed', private.email_of(new.owner_id),
      jsonb_build_object('shelter', new.name, 'status', new.status, 'previous', old.status, 'note', coalesce(new.review_note, '')));
  end if;
  return new;
end $$;

create trigger notify_shelter after insert or update of status on public.shelters
  for each row execute function private.on_shelter();

-- ---------- Delivery ----------

create function private.outbox_secret_ok(p_secret text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(length(p_secret) >= 32 and p_secret = (
    select decrypted_secret from vault.decrypted_secrets where name = 'send_emails_secret'), false)
$$;

/** For the Edge Function: up to p_limit notices to send now. A notice is tried at most 5 times. */
create function public.claim_outbox(p_secret text, p_limit int default 20)
returns table (id bigint, kind text, to_email text, data jsonb)
language plpgsql security definer set search_path = '' as $$
begin
  if not private.outbox_secret_ok(p_secret) then raise exception 'not_allowed' using errcode = '42501'; end if;
  return query
    update private.outbox o set claimed_at = now(), attempts = o.attempts + 1
    where o.id in (
      select p.id from private.outbox p
      where p.sent_at is null and p.attempts < 5 and (p.claimed_at is null or p.claimed_at < now() - interval '5 minutes')
      order by p.created_at limit least(greatest(p_limit, 1), 50)
      for update skip locked)
    returning o.id, o.kind, o.to_email, o.data;
end $$;

/** For the Edge Function: a notice was sent (p_error null), or failed and is tried again later. */
create function public.finish_outbox(p_secret text, p_id bigint, p_error text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.outbox_secret_ok(p_secret) then raise exception 'not_allowed' using errcode = '42501'; end if;
  update private.outbox set
    sent_at = case when p_error is null then now() end,
    claimed_at = case when p_error is null then claimed_at end,
    last_error = left(p_error, 500)
  where id = p_id;
end $$;

revoke execute on function public.claim_outbox(text, int), public.finish_outbox(text, bigint, text) from public;
grant execute on function public.claim_outbox(text, int), public.finish_outbox(text, bigint, text) to anon, authenticated;
revoke execute on function private.email_of(uuid), private.notify(text, text, jsonb), private.outbox_secret_ok(text),
  private.on_application(), private.on_shelter() from public, anon, authenticated;

/** Wakes the Edge Function when notices wait. Needs the Vault secrets send_emails_url and send_emails_secret. */
create function private.kick_emails() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'send_emails_url');
  v_secret text := (select decrypted_secret from vault.decrypted_secrets where name = 'send_emails_secret');
begin
  if v_url is null or v_secret is null then return; end if;
  if not exists (select 1 from private.outbox where sent_at is null and attempts < 5) then return; end if;
  perform net.http_post(url := v_url, body := '{}'::jsonb,
    headers := jsonb_build_object('content-type', 'application/json', 'x-notify-secret', v_secret));
end $$;
revoke execute on function private.kick_emails() from public, anon, authenticated;

select cron.schedule('send-emails', '* * * * *', 'select private.kick_emails()');

-- Sent notices are kept 90 days.
select cron.schedule('delete-old-emails', '23 4 * * *', $$delete from private.outbox where created_at < now() - interval '90 days'$$);
