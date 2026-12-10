-- Plato Lleno: shelters list pets, adopters apply, donations trigger feedings.
-- New tables are not exposed automatically, so every table needs both GRANTs and RLS.

-- ---------- Tables ----------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('shelter', 'adopter')),
  name text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now()
);

create table public.shelters (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  barrio text not null default '' check (char_length(barrio) <= 80),
  description text not null default '' check (char_length(description) <= 1000),
  phone text not null default '' check (char_length(phone) <= 40),
  created_at timestamptz not null default now()
);

create table public.pets (
  id uuid primary key default gen_random_uuid(),
  shelter_id uuid not null references public.shelters (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  species text not null check (species in ('dog', 'cat', 'other')),
  sex text not null default 'unknown' check (sex in ('female', 'male', 'unknown')),
  age text not null default '' check (char_length(age) <= 40),
  size text not null default 'medium' check (size in ('small', 'medium', 'large')),
  status text not null default 'available' check (status in ('available', 'in_treatment', 'adopted')),
  story text not null default '' check (char_length(story) <= 2000),
  photo_url text,
  daily_portions int not null default 5 check (daily_portions between 0 and 20),
  created_at timestamptz not null default now()
);
create index on public.pets (shelter_id);

create table public.adoption_requests (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  applicant_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  applicant_name text not null check (char_length(applicant_name) between 1 and 80),
  phone text not null check (char_length(phone) between 1 and 40),
  housing text not null default '' check (char_length(housing) <= 200),
  message text not null default '' check (char_length(message) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  created_at timestamptz not null default now(),
  unique (pet_id, applicant_id)
);
create index on public.adoption_requests (applicant_id);

create table public.donations (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  shelter_id uuid not null references public.shelters (id) on delete cascade,
  donor_name text not null check (char_length(donor_name) between 1 and 40),
  amount int not null check (amount between 100 and 1000000),
  outcome text not null check (outcome in ('feeding', 'fund')),
  created_at timestamptz not null default now()
);
create index on public.donations (shelter_id);

-- shelter_id null = the demo feeder, which serves every shelter.
create table public.devices (
  id uuid primary key default gen_random_uuid(),
  shelter_id uuid references public.shelters (id) on delete cascade,
  name text not null,
  token_hash text not null unique,
  last_seen timestamptz
);

create table public.feedings (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  donor_name text not null,
  source text not null default 'donation' check (source in ('donation', 'schedule', 'twitch')),
  status text not null default 'pending' check (status in ('pending', 'dispensing', 'done', 'failed')),
  device_id uuid references public.devices (id) on delete set null,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  done_at timestamptz
);
create index on public.feedings (pet_id, created_at);
create index on public.feedings (created_at) where status = 'pending';

-- ---------- Profiles are created on sign-up ----------

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, role, name) values (
    new.id,
    case when new.raw_user_meta_data ->> 'role' = 'shelter' then 'shelter' else 'adopter' end,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(new.email, '@', 1), 'Sin nombre'), 80)
  );
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Helpers for the rules ----------

create function public.owns_shelter(p_shelter_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shelters s where s.id = p_shelter_id and s.owner_id = (select auth.uid()))
$$;

create function public.owns_pet(p_pet_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.pets p join public.shelters s on s.id = p.shelter_id
    where p.id = p_pet_id and s.owner_id = (select auth.uid()))
$$;

create function public.has_role(p_role text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = p_role)
$$;

-- ---------- Rules ----------

alter table public.profiles enable row level security;
alter table public.shelters enable row level security;
alter table public.pets enable row level security;
alter table public.adoption_requests enable row level security;
alter table public.donations enable row level security;
alter table public.feedings enable row level security;
alter table public.devices enable row level security;  -- no policies: only the functions below reach it

revoke all on public.profiles, public.shelters, public.pets, public.adoption_requests,
  public.donations, public.feedings, public.devices from anon, authenticated;

grant select on public.shelters, public.pets, public.feedings to anon, authenticated;
grant select on public.profiles, public.donations to authenticated;
grant insert (name, barrio, description, phone), update (name, barrio, description, phone)
  on public.shelters to authenticated;
grant insert, update, delete on public.pets to authenticated;
grant select on public.adoption_requests to authenticated;
grant insert (pet_id, applicant_name, phone, housing, message) on public.adoption_requests to authenticated;

create policy "own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));

create policy "anyone sees shelters" on public.shelters for select to anon, authenticated using (true);
create policy "shelters create their own" on public.shelters for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.has_role('shelter'));
create policy "shelters edit their own" on public.shelters for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy "anyone sees pets" on public.pets for select to anon, authenticated using (true);
create policy "shelters add their pets" on public.pets for insert to authenticated
  with check (public.owns_shelter(shelter_id));
create policy "shelters edit their pets" on public.pets for update to authenticated
  using (public.owns_shelter(shelter_id)) with check (public.owns_shelter(shelter_id));
create policy "shelters delete their pets" on public.pets for delete to authenticated
  using (public.owns_shelter(shelter_id));

create policy "anyone sees feedings" on public.feedings for select to anon, authenticated using (true);
create policy "shelters see their donations" on public.donations for select to authenticated
  using (public.owns_shelter(shelter_id));

create policy "applicant and shelter see requests" on public.adoption_requests for select to authenticated
  using (applicant_id = (select auth.uid()) or public.owns_pet(pet_id));
create policy "adopters apply" on public.adoption_requests for insert to authenticated
  with check (
    applicant_id = (select auth.uid()) and public.has_role('adopter')
    and exists (select 1 from public.pets p where p.id = pet_id and p.status = 'available'));

-- ---------- Actions ----------

-- Simulated payment. Feeds the pet, or goes to the shelter's fund once the daily cap is reached.
create function public.donate(p_pet_id uuid, p_amount int, p_donor_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_pet public.pets;
  v_day timestamptz := date_trunc('day', now() at time zone 'America/Argentina/Buenos_Aires')
                       at time zone 'America/Argentina/Buenos_Aires';
  v_donor text := left(coalesce(nullif(trim(p_donor_name), ''), 'Alguien'), 40);
  v_today int;
  v_feeding uuid;
begin
  -- Lock the pet so simultaneous donations cannot both take the last portion.
  select * into v_pet from public.pets where id = p_pet_id for update;
  if not found then raise exception 'pet_not_found'; end if;
  if p_amount is null or p_amount not between 100 and 1000000 then raise exception 'invalid_amount'; end if;

  select count(*) into v_today from public.feedings where pet_id = p_pet_id and created_at >= v_day;
  if v_pet.status <> 'adopted' and v_today < v_pet.daily_portions then
    insert into public.feedings (pet_id, donor_name) values (p_pet_id, v_donor) returning id into v_feeding;
  end if;
  insert into public.donations (pet_id, shelter_id, donor_name, amount, outcome)
    values (p_pet_id, v_pet.shelter_id, v_donor, p_amount, case when v_feeding is null then 'fund' else 'feeding' end);
  return jsonb_build_object('outcome', case when v_feeding is null then 'fund' else 'feeding' end, 'feeding_id', v_feeding);
end $$;

-- Accepting marks the pet adopted and rejects the other pending requests.
create function public.decide_adoption(p_request_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_pet_id uuid;
  v_pet public.pets;
begin
  select pet_id into v_pet_id from public.adoption_requests where id = p_request_id;
  if v_pet_id is null or not public.owns_pet(v_pet_id) then raise exception 'not_allowed'; end if;
  select * into v_pet from public.pets where id = v_pet_id for update;
  if p_accept and v_pet.status = 'adopted' then raise exception 'already_adopted'; end if;

  update public.adoption_requests set status = case when p_accept then 'accepted' else 'rejected' end
    where id = p_request_id and status = 'pending';
  if not found then raise exception 'already_decided'; end if;
  if p_accept then
    update public.pets set status = 'adopted' where id = v_pet_id;
    update public.adoption_requests set status = 'rejected' where pet_id = v_pet_id and status = 'pending';
  end if;
end $$;

-- The feeder asks for work. Returns one row, or none.
create function public.claim_feeding(p_token text)
returns table (feeding_id uuid, pet_name text, donor_name text)
language plpgsql security definer set search_path = '' as $$
declare
  v_device public.devices;
begin
  update public.devices d set last_seen = now()
    where d.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') returning * into v_device;
  if not found then raise exception 'unknown_device'; end if;

  -- A feeding that never reported back is failed, not retried: food may already have dropped.
  update public.feedings f set status = 'failed'
    where f.device_id = v_device.id and f.status = 'dispensing' and f.claimed_at < now() - interval '1 minute';

  return query
    update public.feedings f set status = 'dispensing', claimed_at = now(), device_id = v_device.id
    from public.pets p
    where p.id = f.pet_id and f.id = (
      select f2.id from public.feedings f2 join public.pets p2 on p2.id = f2.pet_id
      where f2.status = 'pending' and (v_device.shelter_id is null or p2.shelter_id = v_device.shelter_id)
      order by f2.created_at limit 1 for update of f2 skip locked)
    returning f.id, p.name, f.donor_name;
end $$;

create function public.complete_feeding(p_token text, p_feeding_id uuid, p_ok boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.feedings f set status = case when p_ok then 'done' else 'failed' end, done_at = now()
    from public.devices d
    where f.id = p_feeding_id and f.device_id = d.id and f.status = 'dispensing'
      and d.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  if not found then raise exception 'not_allowed'; end if;
end $$;

revoke execute on function public.owns_shelter(uuid), public.owns_pet(uuid), public.has_role(text),
  public.donate(uuid, int, text), public.decide_adoption(uuid, boolean),
  public.claim_feeding(text), public.complete_feeding(text, uuid, boolean) from public, anon, authenticated;
grant execute on function public.owns_shelter(uuid), public.owns_pet(uuid), public.has_role(text),
  public.decide_adoption(uuid, boolean) to authenticated;
grant execute on function public.donate(uuid, int, text), public.claim_feeding(text),
  public.complete_feeding(text, uuid, boolean) to anon, authenticated;

-- ---------- Photos: pet-photos/<shelter_id>/<file> ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('pet-photos', 'pet-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

create policy "shelters upload to their folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'pet-photos' and exists (
    select 1 from public.shelters s
    where s.owner_id = (select auth.uid()) and s.id::text = (storage.foldername(objects.name))[1]));

-- ---------- Live updates ----------

alter publication supabase_realtime add table public.pets, public.feedings, public.adoption_requests, public.donations;
