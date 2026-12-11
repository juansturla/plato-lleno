-- Shelters need an admin's approval before they are public. Admins act only with MFA, every action is logged,
-- and anyone can report a pet, shelter or user. See section 1 of the production spec.

-- ---------- Admins and suspensions (private: not reachable through the API) ----------

create table private.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create table private.suspensions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  note text not null,
  created_at timestamptz not null default now()
);

-- Rules call the helpers below, so the API roles need to reach the schema, not its tables.
grant usage on schema private to anon, authenticated;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.admins a where a.user_id = (select auth.uid()))
    and coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
$$;

create function private.is_suspended() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.suspensions s where s.user_id = (select auth.uid()))
$$;

create function private.is_anonymous() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false)
$$;

-- ---------- Shelters wait for review ----------

-- review_note explains a rejection or suspension to the owner; it is cleared on approval.
alter table public.shelters
  add column status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'suspended')),
  add column review_note text check (char_length(review_note) <= 500);

-- What an admin checks before approving. Never public: only the owner and admins read it.
create table public.shelter_details (
  shelter_id uuid primary key references public.shelters (id) on delete cascade,
  contact_name text not null default '' check (char_length(contact_name) <= 80),
  address text not null default '' check (char_length(address) <= 200),
  links text not null default '' check (char_length(links) <= 500),
  cuit text not null default '' check (char_length(cuit) <= 20),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz
);

-- Shelters that were already public stay public.
update public.shelters set status = 'approved';
insert into public.shelter_details (shelter_id, reviewed_at) select id, now() from public.shelters;

create function private.shelter_is_approved(p_shelter_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shelters s where s.id = p_shelter_id and s.status = 'approved')
$$;

grant execute on function private.is_admin(), private.is_suspended(), private.is_anonymous(),
  private.shelter_is_approved(uuid) to anon, authenticated;

-- Shelters are created and edited only through save_my_shelter, which writes both tables together.
revoke insert, update on public.shelters from authenticated;

alter table public.shelter_details enable row level security;
revoke all on public.shelter_details from anon, authenticated;
grant select on public.shelter_details to authenticated;
create policy "owners and admins read shelter details" on public.shelter_details for select to authenticated
  using (public.owns_shelter(shelter_id) or private.is_admin());

drop policy "anyone sees shelters" on public.shelters;
create policy "anyone sees approved shelters" on public.shelters for select to anon, authenticated
  using (status = 'approved');
create policy "owners see their shelter" on public.shelters for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "admins see every shelter" on public.shelters for select to authenticated
  using (private.is_admin());

drop policy "shelters create their own" on public.shelters;
drop policy "shelters edit their own" on public.shelters;

-- Creates the signed-in user's shelter, or edits it. A new shelter waits for review. Returns its id.
create function public.save_my_shelter(p_name text, p_barrio text, p_description text, p_phone text,
  p_contact_name text, p_address text, p_links text, p_cuit text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not public.has_role('shelter') or private.is_anonymous() or private.is_suspended() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.shelters (owner_id, name, barrio, description, phone)
    values ((select auth.uid()), trim(p_name), trim(p_barrio), trim(p_description), trim(p_phone))
    on conflict (owner_id) do update
      set name = excluded.name, barrio = excluded.barrio, description = excluded.description, phone = excluded.phone
    returning id into v_id;
  insert into public.shelter_details (shelter_id, contact_name, address, links, cuit)
    values (v_id, trim(p_contact_name), trim(p_address), trim(p_links), trim(p_cuit))
    on conflict (shelter_id) do update
      set contact_name = excluded.contact_name, address = excluded.address, links = excluded.links, cuit = excluded.cuit;
  return v_id;
end $$;

-- A rejected shelter, once corrected, goes back to the queue.
create function public.resubmit_shelter() returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.shelters set status = 'pending' where owner_id = (select auth.uid()) and status = 'rejected';
  if not found then raise exception 'not_allowed'; end if;
end $$;

-- ---------- Pets: only approved shelters, and admins can hide one ----------

alter table public.pets
  add column hidden_at timestamptz,
  add column hidden_reason text check (char_length(hidden_reason) <= 500);

revoke insert, update on public.pets from authenticated;
grant insert (shelter_id, name, species, sex, age, size, status, story, photo_url, daily_portions),
  update (name, species, sex, age, size, status, story, photo_url, daily_portions, archived_at) on public.pets to authenticated;

drop policy "anyone sees listed pets" on public.pets;
create policy "anyone sees listed pets" on public.pets for select to anon, authenticated
  using (archived_at is null and hidden_at is null and private.shelter_is_approved(shelter_id));
drop policy "shelters see their archived pets" on public.pets;
create policy "shelters see all their pets" on public.pets for select to authenticated
  using (public.owns_shelter(shelter_id));
create policy "admins see every pet" on public.pets for select to authenticated
  using (private.is_admin());

drop policy "shelters add their pets" on public.pets;
create policy "shelters add their pets" on public.pets for insert to authenticated
  with check (public.owns_shelter(shelter_id) and private.shelter_is_approved(shelter_id) and not private.is_suspended());
drop policy "shelters edit their pets" on public.pets;
create policy "shelters edit their pets" on public.pets for update to authenticated
  using (public.owns_shelter(shelter_id) and private.shelter_is_approved(shelter_id))
  with check (public.owns_shelter(shelter_id) and private.shelter_is_approved(shelter_id));

drop policy "shelters upload to their folder" on storage.objects;
create policy "shelters upload to their folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'pet-photos' and exists (
    select 1 from public.shelters s
    where s.owner_id = (select auth.uid()) and s.status = 'approved' and s.id::text = (storage.foldername(objects.name))[1]));

-- ---------- Applications: only for listed pets, never from suspended users ----------

drop policy "adopters apply" on public.adoption_requests;
create policy "adopters apply" on public.adoption_requests for insert to authenticated
  with check (
    applicant_id = (select auth.uid()) and public.has_role('adopter') and not public.owns_pet(pet_id)
    and not private.is_suspended()
    and exists (select 1 from public.pets p
                where p.id = pet_id and p.status in ('available', 'in_process') and p.archived_at is null
                  and p.hidden_at is null and private.shelter_is_approved(p.shelter_id)));

create or replace function public.decide_adoption(p_request_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_pet_id uuid;
  v_pet public.pets;
begin
  select pet_id into v_pet_id from public.adoption_requests where id = p_request_id;
  if v_pet_id is null or not public.owns_pet(v_pet_id) then raise exception 'not_allowed'; end if;
  select * into v_pet from public.pets where id = v_pet_id for update;
  if not private.shelter_is_approved(v_pet.shelter_id) then raise exception 'not_allowed'; end if;
  if p_accept and v_pet.status = 'adopted' then raise exception 'already_adopted'; end if;

  update public.adoption_requests set status = case when p_accept then 'accepted' else 'rejected' end
    where id = p_request_id and status = 'pending';
  if not found then raise exception 'already_decided'; end if;
  if p_accept then
    update public.pets set status = 'adopted' where id = v_pet_id;
    update public.adoption_requests set status = 'rejected' where pet_id = v_pet_id and status = 'pending';
  end if;
end $$;

-- Totals count approved shelters only.
create or replace function public.impact_stats() returns table (
  shelter_id uuid, name text, barrio text, donated bigint, donations bigint, meals bigint, pending_requests bigint)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, s.barrio,
    coalesce((select sum(d.amount) from public.donations d where d.shelter_id = s.id), 0),
    (select count(*) from public.donations d where d.shelter_id = s.id),
    (select count(*) from public.feedings f join public.pets p on p.id = f.pet_id where p.shelter_id = s.id and f.status = 'done'),
    (select count(*) from public.adoption_requests r join public.pets p on p.id = r.pet_id where p.shelter_id = s.id and r.status = 'pending')
  from public.shelters s
  where s.status = 'approved'
$$;

-- ---------- Audit log and reports ----------

create table public.admin_actions (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references auth.users (id) on delete set null,
  action text not null,
  target_type text not null check (target_type in ('shelter', 'pet', 'user', 'report')),
  target_id uuid not null,
  note text,
  created_at timestamptz not null default now()
);
create index on public.admin_actions (created_at desc);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('shelter', 'pet', 'user', 'application')),
  target_id uuid not null,
  reason text not null check (char_length(reason) between 1 and 500),
  reporter_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null,
  resolution_note text check (char_length(resolution_note) <= 500)
);
create index on public.reports (created_at) where resolved_at is null;

alter table public.admin_actions enable row level security;
alter table public.reports enable row level security;
revoke all on public.admin_actions, public.reports from anon, authenticated;
grant select on public.admin_actions, public.reports to authenticated;
create policy "admins read the audit log" on public.admin_actions for select to authenticated using (private.is_admin());
create policy "admins read reports" on public.reports for select to authenticated using (private.is_admin());

create function private.log_action(p_action text, p_target_type text, p_target_id uuid, p_note text) returns void
language sql security definer set search_path = '' as $$
  insert into public.admin_actions (admin_id, action, target_type, target_id, note)
    values ((select auth.uid()), p_action, p_target_type, p_target_id, nullif(trim(p_note), ''))
$$;
revoke execute on function private.log_action(text, text, uuid, text) from public, anon, authenticated;

create function private.require_admin() returns void
language plpgsql stable set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not_allowed'; end if;
end $$;

-- Anyone, signed in or not, can report something to the admins.
create function public.report(p_target_type text, p_target_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.reports (target_type, target_id, reason, reporter_id)
    values (p_target_type, p_target_id, left(trim(p_reason), 500), (select auth.uid()));
end $$;

-- A shelter marks an application as spam: it is rejected and reported, with the phone number.
create function public.mark_spam(p_request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_request public.adoption_requests;
begin
  select * into v_request from public.adoption_requests where id = p_request_id;
  if not found or not public.owns_pet(v_request.pet_id) then raise exception 'not_allowed'; end if;
  update public.adoption_requests set status = 'rejected' where id = p_request_id and status = 'pending';
  if not found then raise exception 'already_decided'; end if;
  insert into public.reports (target_type, target_id, reason, reporter_id)
    values ('application', p_request_id, 'Spam: ' || v_request.applicant_name || ', ' || v_request.phone, (select auth.uid()));
end $$;

-- ---------- Admin actions ----------

create function public.my_admin_status() returns text
language sql stable security definer set search_path = '' as $$
  select case
    when not exists (select 1 from private.admins a where a.user_id = (select auth.uid())) then 'none'
    when coalesce((select auth.jwt()) ->> 'aal', '') <> 'aal2' then 'needs_mfa'
    else 'ok' end
$$;

-- p_decision: approve (pending or rejected), reject (pending, with a reason), suspend (approved, with a reason),
-- restore (suspended).
create function public.review_shelter(p_shelter_id uuid, p_decision text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_from text[];
  v_to text;
begin
  perform private.require_admin();
  case p_decision
    when 'approve' then v_from := array['pending', 'rejected']; v_to := 'approved';
    when 'reject' then v_from := array['pending']; v_to := 'rejected';
    when 'suspend' then v_from := array['approved']; v_to := 'suspended';
    when 'restore' then v_from := array['suspended']; v_to := 'approved';
    else raise exception 'invalid_decision';
  end case;
  if p_decision in ('reject', 'suspend') and coalesce(trim(p_note), '') = '' then raise exception 'note_required'; end if;

  update public.shelters
    set status = v_to, review_note = case when v_to in ('rejected', 'suspended') then trim(p_note) end
    where id = p_shelter_id and status = any (v_from);
  if not found then raise exception 'not_allowed_now'; end if;
  insert into public.shelter_details (shelter_id, reviewed_by, reviewed_at) values (p_shelter_id, (select auth.uid()), now())
    on conflict (shelter_id) do update set reviewed_by = excluded.reviewed_by, reviewed_at = excluded.reviewed_at;
  perform private.log_action(p_decision || '_shelter', 'shelter', p_shelter_id, p_note);
end $$;

create function public.set_pet_hidden(p_pet_id uuid, p_hidden boolean, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_hidden and coalesce(trim(p_note), '') = '' then raise exception 'note_required'; end if;
  update public.pets set hidden_at = case when p_hidden then now() end,
    hidden_reason = case when p_hidden then trim(p_note) end
    where id = p_pet_id;
  if not found then raise exception 'not_found'; end if;
  perform private.log_action(case when p_hidden then 'hide_pet' else 'unhide_pet' end, 'pet', p_pet_id, p_note);
end $$;

-- Suspending also bans the account in Auth, so it can't sign in or refresh its session.
create function public.set_user_suspended(p_user_id uuid, p_suspended boolean, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_user_id = (select auth.uid()) then raise exception 'not_allowed'; end if;
  if p_suspended then
    if coalesce(trim(p_note), '') = '' then raise exception 'note_required'; end if;
    insert into private.suspensions (user_id, note) values (p_user_id, trim(p_note))
      on conflict (user_id) do update set note = excluded.note;
    update auth.users set banned_until = 'infinity' where id = p_user_id;
  else
    delete from private.suspensions where user_id = p_user_id;
    update auth.users set banned_until = null where id = p_user_id;
  end if;
  if not found then raise exception 'not_found'; end if;
  perform private.log_action(case when p_suspended then 'suspend_user' else 'restore_user' end, 'user', p_user_id, p_note);
end $$;

create function public.resolve_report(p_report_id uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.reports set resolved_at = now(), resolved_by = (select auth.uid()), resolution_note = nullif(trim(p_note), '')
    where id = p_report_id and resolved_at is null;
  if not found then raise exception 'not_allowed_now'; end if;
  perform private.log_action('resolve_report', 'report', p_report_id, p_note);
end $$;

-- ---------- What the admin panel reads ----------

-- Shelters with their owner's email. p_status null: all.
create function public.admin_shelters(p_status text default null) returns table (
  id uuid, name text, barrio text, description text, phone text, contact_name text, address text, links text, cuit text,
  status text, review_note text, reviewed_at timestamptz, created_at timestamptz, owner_id uuid, owner_email text, pets bigint)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, s.barrio, s.description, s.phone,
    coalesce(d.contact_name, ''), coalesce(d.address, ''), coalesce(d.links, ''), coalesce(d.cuit, ''),
    s.status, s.review_note, d.reviewed_at, s.created_at, s.owner_id, u.email::text,
    (select count(*) from public.pets p where p.shelter_id = s.id and p.archived_at is null)
  from public.shelters s join auth.users u on u.id = s.owner_id left join public.shelter_details d on d.shelter_id = s.id
  where private.is_admin() and (p_status is null or s.status = p_status)
  order by s.created_at
$$;

create function public.admin_find_users(p_query text) returns table (
  user_id uuid, email text, created_at timestamptz, names text, roles text[], suspended boolean, shelter_id uuid, shelter_name text)
language sql stable security definer set search_path = '' as $$
  select u.id, u.email::text, u.created_at,
    (select string_agg(distinct p.name, ', ') from public.profiles p where p.id = u.id),
    array(select p.role from public.profiles p where p.id = u.id order by p.role),
    exists (select 1 from private.suspensions x where x.user_id = u.id),
    s.id, s.name
  from auth.users u left join public.shelters s on s.owner_id = u.id
  where private.is_admin() and length(trim(p_query)) >= 2 and (
    u.email ilike '%' || trim(p_query) || '%' or s.name ilike '%' || trim(p_query) || '%'
    or exists (select 1 from public.profiles p where p.id = u.id and p.name ilike '%' || trim(p_query) || '%'))
  order by u.created_at desc
  limit 50
$$;

create function public.admin_stats() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'shelters', (select jsonb_object_agg(st, (select count(*) from public.shelters s where s.status = st))
                 from unnest(array['pending', 'approved', 'rejected', 'suspended']) st),
    'pets', (select jsonb_object_agg(st, (select count(*) from public.pets p where p.status = st and p.archived_at is null))
             from unnest(array['available', 'in_process', 'in_treatment', 'adopted']) st),
    'waiting_over_48h', (select count(*) from public.shelters where status = 'pending' and created_at < now() - interval '48 hours'),
    'approved_without_pets', (select count(*) from public.shelters s where s.status = 'approved'
      and not exists (select 1 from public.pets p where p.shelter_id = s.id and p.archived_at is null)),
    'open_reports', (select count(*) from public.reports where resolved_at is null),
    'weeks', (select jsonb_agg(jsonb_build_object(
        'week', w,
        'applications', (select count(*) from public.adoption_requests r where r.created_at >= w and r.created_at < w + interval '1 week'),
        'adoptions', (select count(*) from public.adoption_requests r
                      where r.status = 'accepted' and r.created_at >= w and r.created_at < w + interval '1 week'))
        order by w)
      from generate_series(date_trunc('week', now()) - interval '7 weeks', date_trunc('week', now()), interval '1 week') w),
    'months', (select jsonb_agg(jsonb_build_object(
        'month', m,
        'donated', (select coalesce(sum(d.amount), 0) from public.donations d where d.created_at >= m and d.created_at < m + interval '1 month'))
        order by m)
      from generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m));
end $$;

-- ---------- Who can call what ----------

revoke execute on function public.save_my_shelter(text, text, text, text, text, text, text, text), public.resubmit_shelter(), public.report(text, uuid, text), public.mark_spam(uuid),
  public.my_admin_status(), public.review_shelter(uuid, text, text), public.set_pet_hidden(uuid, boolean, text),
  public.set_user_suspended(uuid, boolean, text), public.resolve_report(uuid, text), public.admin_shelters(text),
  public.admin_find_users(text), public.admin_stats(), private.require_admin() from public, anon, authenticated;
grant execute on function public.report(text, uuid, text) to anon, authenticated;
grant execute on function public.save_my_shelter(text, text, text, text, text, text, text, text),
  public.resubmit_shelter(), public.mark_spam(uuid), public.my_admin_status(),
  public.review_shelter(uuid, text, text), public.set_pet_hidden(uuid, boolean, text),
  public.set_user_suspended(uuid, boolean, text), public.resolve_report(uuid, text), public.admin_shelters(text),
  public.admin_find_users(text), public.admin_stats(), private.require_admin() to authenticated;

alter publication supabase_realtime add table public.shelters, public.reports;
