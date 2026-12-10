-- Run: supabase db query --remote --yes --file supabase/tests/restock.sql
-- It always ends in an error on purpose, which undoes everything. Success reads "ALL PASSED".
do $$
declare
  v_on uuid; v_off uuid; v_n int; v_pet public.pets;
begin
  select id into v_on from public.shelters where restock_below > 0 order by created_at limit 1;
  select id into v_off from public.shelters where id <> v_on order by created_at limit 1;
  update public.shelters set restock_below = case when id = v_on then 3 else 0 end;
  update public.pets set status = 'adopted';

  perform private.restock_shelters();
  select count(*) into v_n from public.pets where shelter_id = v_on and status = 'available';
  if v_n <> 1 then raise exception 'FAILED: one animal per run, got %', v_n; end if;
  select * into v_pet from public.pets where shelter_id = v_on and status = 'available';
  if v_pet.photo_url not like '/pets/%.jpg' or v_pet.story = '' or v_pet.story like '%{n}%' or position(v_pet.name in v_pet.story) = 0 then
    raise exception 'FAILED: incomplete animal: %', v_pet; end if;

  for i in 1..5 loop perform private.restock_shelters(); end loop;
  select count(*) into v_n from public.pets where shelter_id = v_on and status = 'available';
  if v_n <> 3 then raise exception 'FAILED: stops at the threshold of 3, got %', v_n; end if;
  select count(distinct photo_url) into v_n from public.pets where shelter_id = v_on and status = 'available';
  if v_n <> 3 then raise exception 'FAILED: repeated photos among available pets'; end if;
  select count(distinct name) into v_n from public.pets where shelter_id = v_on and status = 'available';
  if v_n <> 3 then raise exception 'FAILED: repeated names among available pets'; end if;

  select count(*) into v_n from public.pets where shelter_id = v_off and status = 'available';
  if v_n <> 0 then raise exception 'FAILED: touched a shelter that did not opt in'; end if;
  if has_function_privilege('anon', 'private.restock_shelters()', 'execute') then raise exception 'FAILED: anon can run it'; end if;
  if has_column_privilege('authenticated', 'public.shelters', 'restock_below', 'update') then raise exception 'FAILED: users can set their own threshold'; end if;
  if not exists (select 1 from cron.job where jobname = 'restock-shelters' and active) then raise exception 'FAILED: not scheduled'; end if;
  raise exception 'ALL PASSED';
end $$;
