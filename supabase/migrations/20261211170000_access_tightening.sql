-- Tighter access: nobody reads who owns a shelter, the helper checks leave the API, and shelters can delete their photos.

-- ---------- has_feeder: a column, not a computed field ----------
-- A computed field takes the whole row, which needs every column: it can't coexist with hiding owner_id.
drop function public.has_feeder(public.shelters);
alter table public.shelters add column has_feeder boolean not null default false;
update public.shelters s set has_feeder = exists (select 1 from public.devices d where d.shelter_id = s.id);

create function private.sync_has_feeder() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.shelters s set has_feeder = exists (select 1 from public.devices d where d.shelter_id = s.id)
  where s.id in (case when tg_op <> 'INSERT' then old.shelter_id end, case when tg_op <> 'DELETE' then new.shelter_id end);
  return null;
end $$;
revoke execute on function private.sync_has_feeder() from public, anon, authenticated;
create trigger sync_has_feeder after insert or delete or update of shelter_id on public.devices
  for each row execute function private.sync_has_feeder();

-- ---------- owner_id stays private ----------
revoke select on public.shelters from anon, authenticated;
grant select (id, name, barrio, description, phone, created_at, status, review_note, has_feeder) on public.shelters to anon, authenticated;

/** The signed-in user's shelter, if any: what the dashboard and the seed used to find through owner_id. */
create function public.my_shelter_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.shelters where owner_id = (select auth.uid())
$$;
revoke execute on function public.my_shelter_id() from public, anon;
grant execute on function public.my_shelter_id() to authenticated;

-- Realtime sends whole rows: publish shelters without owner_id.
alter publication supabase_realtime drop table public.shelters;
alter publication supabase_realtime add table public.shelters (id, name, barrio, description, phone, created_at, status, review_note, has_feeder);

-- ---------- Helper checks out of the API ----------
-- Policies point to functions, not names, so they keep working. Function bodies name them: rewrite those.
alter function public.has_role(text) set schema private;
alter function public.owns_pet(uuid) set schema private;
alter function public.owns_shelter(uuid) set schema private;

do $$
declare
  r record;
begin
  for r in
    select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private') and p.prokind = 'f' and p.prosrc ~ 'public\.(owns_pet|owns_shelter|has_role)\('
  loop
    execute regexp_replace(pg_get_functiondef(r.oid), 'public\.(owns_pet|owns_shelter|has_role)\(', 'private.\1(', 'g');
  end loop;
end $$;

-- ---------- Photos ----------

/** The photo path is in a folder of the caller's shelter (approved, when p_approved_only). */
create function private.my_photo_folder(p_name text, p_approved_only boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shelters s
    where s.owner_id = (select auth.uid()) and s.id::text = (storage.foldername(p_name))[1]
      and (not p_approved_only or s.status = 'approved'))
$$;
revoke execute on function private.my_photo_folder(text, boolean) from public, anon;
grant execute on function private.my_photo_folder(text, boolean) to authenticated;

drop policy "shelters upload to their folder" on storage.objects;
create policy "shelters upload to their folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'pet-photos' and private.my_photo_folder(name, true));
-- When a photo is replaced, the dashboard deletes the old one.
create policy "shelters delete their photos" on storage.objects for delete to authenticated
  using (bucket_id = 'pet-photos' and private.my_photo_folder(name, false));
-- Deleting needs the row to be visible too.
create policy "shelters see their photos" on storage.objects for select to authenticated
  using (bucket_id = 'pet-photos' and private.my_photo_folder(name, false));
