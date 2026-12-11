-- Production cleanup (docs/superpowers/specs/2026-12-11-production-release-design.md):
-- no demo restocking, the feeder kept but switched off, donating off until real payments,
-- pets archived instead of deleted, and records that survive deletes.

-- ---------- No demo restocking ----------

select cron.unschedule('restock-shelters') where exists (select 1 from cron.job where jobname = 'restock-shelters');
drop function if exists private.restock_shelters();
drop table if exists private.animals, private.animal_names;
alter table public.shelters drop column if exists restock_below;

-- ---------- Feeder kept, switched off ----------

-- A shelter has a feeder when a device is registered to it. Read as a column: shelters(*, has_feeder).
create function public.has_feeder(s public.shelters) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.devices d where d.shelter_id = s.id)
$$;
revoke execute on function public.has_feeder(public.shelters) from public;
grant execute on function public.has_feeder(public.shelters) to anon, authenticated;

-- Feeds the pet only if its shelter has its own feeder. Kept for when payments and the feeder are back.
create or replace function public.donate(p_pet_id uuid, p_amount int, p_donor_name text) returns jsonb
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

  if exists (select 1 from public.devices d where d.shelter_id = v_pet.shelter_id) then
    select count(*) into v_today from public.feedings where pet_id = p_pet_id and created_at >= v_day;
    if v_pet.status <> 'adopted' and v_today < v_pet.daily_portions then
      insert into public.feedings (pet_id, donor_name) values (p_pet_id, v_donor) returning id into v_feeding;
    end if;
  end if;
  insert into public.donations (pet_id, shelter_id, donor_name, amount, outcome)
    values (p_pet_id, v_pet.shelter_id, v_donor, p_amount, case when v_feeding is null then 'fund' else 'feeding' end);
  return jsonb_build_object('outcome', case when v_feeding is null then 'fund' else 'feeding' end, 'feeding_id', v_feeding);
end $$;

revoke execute on function public.donate(uuid, int, text), public.claim_feeding(text),
  public.complete_feeding(text, uuid, boolean) from public, anon, authenticated;

-- ---------- Pets are archived, not deleted ----------

alter table public.pets add column archived_at timestamptz;

drop policy "shelters delete their pets" on public.pets;
revoke delete on public.pets from authenticated;

drop policy "anyone sees pets" on public.pets;
create policy "anyone sees listed pets" on public.pets for select to anon, authenticated
  using (archived_at is null);
create policy "shelters see their archived pets" on public.pets for select to authenticated
  using (public.owns_shelter(shelter_id));

drop policy "adopters apply" on public.adoption_requests;
create policy "adopters apply" on public.adoption_requests for insert to authenticated
  with check (
    applicant_id = (select auth.uid()) and public.has_role('adopter') and not public.owns_pet(pet_id)
    and exists (select 1 from public.pets p where p.id = pet_id and p.status = 'available' and p.archived_at is null));

-- ---------- Records survive deletes ----------

alter table public.pets drop constraint pets_shelter_id_fkey,
  add constraint pets_shelter_id_fkey foreign key (shelter_id) references public.shelters (id) on delete restrict;
alter table public.donations drop constraint donations_pet_id_fkey,
  add constraint donations_pet_id_fkey foreign key (pet_id) references public.pets (id) on delete restrict;
alter table public.donations drop constraint donations_shelter_id_fkey,
  add constraint donations_shelter_id_fkey foreign key (shelter_id) references public.shelters (id) on delete restrict;
alter table public.feedings drop constraint feedings_pet_id_fkey,
  add constraint feedings_pet_id_fkey foreign key (pet_id) references public.pets (id) on delete restrict;
alter table public.adoption_requests drop constraint adoption_requests_pet_id_fkey,
  add constraint adoption_requests_pet_id_fkey foreign key (pet_id) references public.pets (id) on delete restrict;
alter table public.shelters drop constraint shelters_owner_id_fkey,
  add constraint shelters_owner_id_fkey foreign key (owner_id) references auth.users (id) on delete restrict;

-- An adopter who deletes their account leaves their applications behind, unlinked.
alter table public.adoption_requests alter column applicant_id drop not null,
  drop constraint adoption_requests_applicant_id_fkey,
  add constraint adoption_requests_applicant_id_fkey foreign key (applicant_id) references auth.users (id) on delete set null;
