-- One login can hold two separate profiles: shelter and adopter.

alter table public.shelters drop constraint shelters_owner_id_fkey,
  add constraint shelters_owner_id_fkey foreign key (owner_id) references auth.users (id) on delete cascade;
alter table public.adoption_requests drop constraint adoption_requests_applicant_id_fkey,
  add constraint adoption_requests_applicant_id_fkey foreign key (applicant_id) references auth.users (id) on delete cascade;
alter table public.profiles drop constraint profiles_pkey, add primary key (id, role),
  alter column id set default auth.uid();

-- A signed-in user adds their other profile. The id always comes from the session.
grant insert (role, name) on public.profiles to authenticated;
create policy "create own profile" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));

-- Sign-ups that don't say which side they're on (Google) start with no profile and pick one in the app.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_user_meta_data ->> 'role' in ('shelter', 'adopter') then
    insert into public.profiles (id, role, name) values (
      new.id, new.raw_user_meta_data ->> 'role',
      left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(new.email, '@', 1), 'Sin nombre'), 80));
  end if;
  return new;
end $$;

-- Someone with both profiles can't apply for their own shelter's pet.
drop policy "adopters apply" on public.adoption_requests;
create policy "adopters apply" on public.adoption_requests for insert to authenticated
  with check (
    applicant_id = (select auth.uid()) and public.has_role('adopter') and not public.owns_pet(pet_id)
    and exists (select 1 from public.pets p where p.id = pet_id and p.status = 'available'));
