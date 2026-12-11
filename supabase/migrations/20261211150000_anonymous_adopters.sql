-- Adopters apply without an account: Supabase anonymous sessions are enough (section 3 of the production spec).
-- Applications go only through apply_for_pet, which creates the adopter profile and enforces daily limits.
-- An anonymous visitor can save their applications with an email; if it already has an account, a one-time
-- token moves them over (start_merge / finish_merge). Idle anonymous sessions are deleted after 30 days.

-- ---------- Applying ----------

alter table public.adoption_requests
  add column phone_digits text generated always as (regexp_replace(phone, '\D', '', 'g')) stored;
create index on public.adoption_requests (phone_digits, created_at);
create index on public.adoption_requests (pet_id);

drop policy "adopters apply" on public.adoption_requests;
revoke insert on public.adoption_requests from authenticated;

-- An anonymous session can hold an adopter profile, never a shelter one.
drop policy "create own profile" on public.profiles;
create policy "create own profile" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()) and (role = 'adopter' or not private.is_anonymous()));

-- Limits per day, counted by account and by phone number (digits only, however it was written).
create function public.apply_for_pet(p_pet_id uuid, p_applicant_name text, p_phone text, p_housing text, p_message text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_phone text := trim(p_phone);
  v_id uuid;
begin
  if v_uid is null or private.is_suspended() then raise exception 'not_allowed' using errcode = '42501'; end if;
  if public.owns_pet(p_pet_id) or not exists (
    select 1 from public.pets p
    where p.id = p_pet_id and p.status in ('available', 'in_process') and p.archived_at is null
      and p.hidden_at is null and private.shelter_is_approved(p.shelter_id)) then
    raise exception 'not_available' using errcode = '42501';
  end if;
  if exists (select 1 from public.adoption_requests r where r.pet_id = p_pet_id and r.applicant_id = v_uid) then
    raise exception 'already_applied' using errcode = '23505';
  end if;
  if (select count(*) from public.adoption_requests r
      where r.applicant_id = v_uid and r.created_at > now() - interval '1 day') >= 5
  or (select count(*) from public.adoption_requests r
      where r.phone_digits = regexp_replace(v_phone, '\D', '', 'g') and r.created_at > now() - interval '1 day') >= 5 then
    raise exception 'too_many';
  end if;

  insert into public.profiles (id, role, name) values (v_uid, 'adopter', left(trim(p_applicant_name), 80))
    on conflict do nothing;
  insert into public.adoption_requests (pet_id, applicant_id, applicant_name, phone, housing, message)
    values (p_pet_id, v_uid, trim(p_applicant_name), v_phone, trim(p_housing), trim(p_message))
    returning id into v_id;
  return v_id;
end $$;

-- ---------- Saving to an account that already exists ----------

create table private.merges (
  token_hash text primary key,
  anon_user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Called by the anonymous session, before it signs in to the account. The token proves it held this session.
create function public.start_merge() returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if not private.is_anonymous() then raise exception 'not_allowed'; end if;
  insert into private.merges (token_hash, anon_user_id)
    values (encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), (select auth.uid()));
  return v_token;
end $$;

-- Called once signed in to the account. Moves the anonymous session's applications, except for pets the
-- account already applied for. Returns how many moved. The token works once, for an hour.
create function public.finish_merge(p_token text) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_anon uuid;
  v_moved int;
begin
  if v_uid is null or private.is_anonymous() then raise exception 'not_allowed'; end if;
  delete from private.merges
    where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
      and created_at > now() - interval '1 hour'
    returning anon_user_id into v_anon;
  if v_anon is null or v_anon = v_uid then raise exception 'invalid_token'; end if;

  insert into public.profiles (id, role, name)
    select v_uid, 'adopter', p.name from public.profiles p where p.id = v_anon and p.role = 'adopter'
    on conflict do nothing;
  update public.adoption_requests r set applicant_id = v_uid
    where r.applicant_id = v_anon
      and not exists (select 1 from public.adoption_requests mine where mine.applicant_id = v_uid and mine.pet_id = r.pet_id);
  get diagnostics v_moved = row_count;
  return v_moved;
end $$;

-- ---------- Cleanup ----------

create function private.delete_idle_anonymous_users() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_deleted int;
begin
  delete from auth.users u
    where u.is_anonymous and u.created_at < now() - interval '30 days'
      and not exists (select 1 from public.adoption_requests r where r.applicant_id = u.id);
  get diagnostics v_deleted = row_count;
  return v_deleted;
end $$;
revoke execute on function private.delete_idle_anonymous_users() from public, anon, authenticated;
select cron.schedule('delete-idle-anonymous-users', '17 4 * * *', 'select private.delete_idle_anonymous_users()');

revoke execute on function public.apply_for_pet(uuid, text, text, text, text), public.start_merge(),
  public.finish_merge(text) from public, anon;
grant execute on function public.apply_for_pet(uuid, text, text, text, text), public.start_merge(),
  public.finish_merge(text) to authenticated;
