-- Donations go to the shelter, for its food or for whatever it needs most; no longer to one pet.
-- And a shelter's Mercado Pago connection can break (access revoked, tokens expired) or be disconnected.

-- ---------- Donations to the shelter ----------

-- pet_id stays for donations made before (the feeder's included); new ones carry none.
alter table public.donations drop constraint donations_purpose_check;
update public.donations set purpose = 'general' where purpose = 'treatment';
alter table public.donations add constraint donations_purpose_check check (purpose in ('food', 'general'));

drop function public.pay_new_donation(text, uuid, uuid, int, text, text);

/** A new donation to a shelter, pending until Mercado Pago confirms it. Returns what the checkout needs, including the shelter's token. */
create function public.pay_new_donation(p_secret text, p_shelter_id uuid, p_amount int, p_purpose text, p_donor_name text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_account public.shelter_payments;
  v_shelter public.shelters;
  v_id uuid;
  v_fee int;
begin
  perform private.require_payments_secret(p_secret);
  select * into v_shelter from public.shelters where id = p_shelter_id and status = 'approved';
  select * into v_account from public.shelter_payments where shelter_id = p_shelter_id and broken_at is null and token_expires_at > now();
  if v_shelter.id is null or v_account.shelter_id is null then raise exception 'not_accepting'; end if;
  if p_amount is null or p_amount < 100 or p_amount > 1000000 then raise exception 'bad_amount'; end if;
  if p_purpose is null or p_purpose not in ('food', 'general') then raise exception 'bad_purpose'; end if;
  v_fee := floor(p_amount * v_account.fee_percent / 100);
  insert into public.donations (shelter_id, donor_name, amount, outcome, status, purpose, fee_amount)
    values (p_shelter_id, left(coalesce(nullif(trim(p_donor_name), ''), 'Anónimo'), 40), p_amount, 'fund', 'pending', p_purpose, v_fee)
    returning id into v_id;
  return jsonb_build_object('donation_id', v_id, 'fee_amount', v_fee, 'shelter', v_shelter.name,
    'access_token', (select decrypted_secret from vault.decrypted_secrets where name = 'mp_access:' || p_shelter_id));
end $$;

/** For create-donation: the checkout could not be created, so the donation will never be paid. */
create function public.pay_abandon(p_secret text, p_donation_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_payments_secret(p_secret);
  update public.donations set status = 'failed' where id = p_donation_id and status = 'pending' and mp_payment_id is null;
end $$;

-- ---------- Broken connections ----------

alter table private.outbox drop constraint outbox_kind_check,
  add constraint outbox_kind_check check (kind in ('application_received', 'application_decided', 'shelter_reviewed', 'shelter_waiting', 'mp_disconnected'));

/** When Mercado Pago stopped answering for the account: set by mp-refresh, create-donation or the daily check. */
alter table public.shelter_payments add column broken_at timestamptz;

/** Marks a shelter's connection broken: no more donations, and one email asking to reconnect. */
create function private.mark_mp_broken(p_shelter uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.shelter_payments set broken_at = now() where shelter_id = p_shelter and broken_at is null;
  if not found then return; end if;
  update public.shelters set accepts_donations = false where id = p_shelter;
  perform private.notify('mp_disconnected', private.email_of(s.owner_id), jsonb_build_object('shelter', s.name))
    from public.shelters s where s.id = p_shelter;
end $$;

create function public.pay_mark_broken(p_secret text, p_shelter_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_payments_secret(p_secret);
  perform private.mark_mp_broken(p_shelter_id);
end $$;

/** Daily: connections whose tokens ran out count as broken. */
create function private.check_mp_accounts() returns void
language sql security definer set search_path = '' as $$
  select private.mark_mp_broken(shelter_id) from public.shelter_payments where broken_at is null and token_expires_at < now()
$$;

-- Connecting again clears it.
create or replace function public.pay_finish_connect(p_secret text, p_state text, p_mp_user_id text, p_access text, p_refresh text, p_expires_in int)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_shelter uuid;
begin
  perform private.require_payments_secret(p_secret);
  delete from private.mp_states where state_hash = encode(extensions.digest(coalesce(p_state, ''), 'sha256'), 'hex')
    and created_at > now() - interval '15 minutes'
    returning shelter_id into v_shelter;
  if v_shelter is null then raise exception 'invalid_state'; end if;
  if exists (select 1 from public.shelter_payments where mp_user_id = p_mp_user_id and shelter_id <> v_shelter) then
    raise exception 'account_in_use';
  end if;
  perform private.put_secret('mp_access:' || v_shelter, p_access);
  perform private.put_secret('mp_refresh:' || v_shelter, p_refresh);
  insert into public.shelter_payments (shelter_id, mp_user_id, fee_percent, token_expires_at)
    values (v_shelter, p_mp_user_id, private.suggested_fee(v_shelter), now() + make_interval(secs => p_expires_in))
    on conflict (shelter_id) do update set mp_user_id = excluded.mp_user_id, token_expires_at = excluded.token_expires_at, broken_at = null;
  update public.shelters set accepts_donations = true where id = v_shelter;
  return v_shelter;
end $$;

-- Broken connections are not refreshed: the shelter reconnects.
create or replace function public.pay_due_refresh(p_secret text) returns table (shelter_id uuid, refresh_token text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_payments_secret(p_secret);
  return query select a.shelter_id, s.decrypted_secret::text from public.shelter_payments a
    join vault.decrypted_secrets s on s.name = 'mp_refresh:' || a.shelter_id
    where a.broken_at is null and a.token_expires_at < now() + interval '30 days';
end $$;

create or replace function private.kick_mp_refresh() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'mp_refresh_url');
  v_secret text := (select decrypted_secret from vault.decrypted_secrets where name = 'payments_secret');
begin
  perform private.check_mp_accounts();
  if v_url is null or v_secret is null then return; end if;
  if not exists (select 1 from public.shelter_payments where broken_at is null and token_expires_at < now() + interval '30 days') then return; end if;
  perform net.http_post(url := v_url, body := '{}'::jsonb,
    headers := jsonb_build_object('content-type', 'application/json', 'x-payments-secret', v_secret));
end $$;

-- ---------- Disconnecting ----------

/** The shelter disconnects its account: its tokens are deleted and donations stop. Past donations stay. */
create function public.disconnect_my_mp() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_shelter uuid := public.my_shelter_id();
begin
  if v_shelter is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  delete from public.shelter_payments where shelter_id = v_shelter;
  delete from vault.secrets where name in ('mp_access:' || v_shelter, 'mp_refresh:' || v_shelter);
  update public.shelters set accepts_donations = false where id = v_shelter;
end $$;

-- ---------- The dashboard ----------

create or replace function public.my_payments() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_shelter uuid := public.my_shelter_id();
  v_account public.shelter_payments;
begin
  if v_shelter is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into v_account from public.shelter_payments where shelter_id = v_shelter;
  return jsonb_build_object(
    'connected', v_account.shelter_id is not null,
    'broken', v_account.broken_at is not null,
    'fee_percent', v_account.fee_percent,
    'suggested_percent', private.suggested_fee(v_shelter),
    'received_30d', private.money_received_30d(v_shelter),
    'months', coalesce((select jsonb_agg(jsonb_build_object('month', m,
        'received', (select coalesce(sum(d.amount), 0) from public.donations d
          where d.shelter_id = v_shelter and d.status = 'approved' and d.created_at >= m and d.created_at < m + interval '1 month'),
        'fees', (select coalesce(sum(d.fee_amount), 0) from public.donations d
          where d.shelter_id = v_shelter and d.status = 'approved' and d.created_at >= m and d.created_at < m + interval '1 month'))
        order by m desc)
      from generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m), '[]'));
end $$;

-- ---------- Who can call what ----------

revoke execute on function public.pay_new_donation(text, uuid, int, text, text), public.pay_mark_broken(text, uuid), public.pay_abandon(text, uuid),
  public.disconnect_my_mp() from public;
grant execute on function public.pay_new_donation(text, uuid, int, text, text), public.pay_mark_broken(text, uuid), public.pay_abandon(text, uuid)
  to anon, authenticated;
grant execute on function public.disconnect_my_mp() to authenticated;
revoke execute on function private.mark_mp_broken(uuid), private.check_mp_accounts() from public, anon, authenticated;
