-- Nobody reads who owns a shelter; helper checks are out of the API; shelters manage only their own photos.
begin;
\ir _helpers.psql
select plan(15);

create temp table t (k text primary key, v uuid) on commit drop;
grant all on t to anon, authenticated;
insert into t values ('s1', tests.new_shelter('uno@test.local')), ('s2', tests.new_shelter('dos@test.local')),
  ('waiting', tests.new_shelter('tres@test.local', 'Nuevo', 'pending'));
create function tests.id(p text) returns uuid language sql as $$ select v from t where k = p $$;
grant execute on function tests.id(text) to anon, authenticated;

-- ---------- owner_id ----------

select tests.act_as(null);
select throws_ok($$ select owner_id from public.shelters $$, '42501', null, 'visitors cannot read who owns a shelter');
select is((select count(*)::int from public.shelters), 2, 'visitors still see the approved shelters');
select throws_ok($$ select public.my_shelter_id() $$, '42501', null, 'visitors have no shelter to look up');
reset role;

select tests.act_as(tests.owner_of(tests.id('s1')));
select throws_ok($$ select owner_id from public.shelters $$, '42501', null, 'shelters cannot read owners either');
select is(public.my_shelter_id(), tests.id('s1'), 'a shelter finds its own');
reset role;
select tests.act_as(tests.owner_of(tests.id('waiting')));
select is(public.my_shelter_id(), tests.id('waiting'), 'also while it waits for review');
reset role;

select ok(not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'shelters'
  and 'owner_id' = any (attnames)), 'live updates do not send owner_id');

-- ---------- has_feeder ----------

insert into public.devices (shelter_id, name, token_hash) values (tests.id('s2'), 'Comedero', 'hash');
select is((select array_agg(id) from public.shelters where has_feeder), array[tests.id('s2')], 'a device gives its shelter a feeder');
delete from public.devices;
select is((select count(*)::int from public.shelters where has_feeder), 0, 'removing it takes the feeder away');

-- ---------- Helpers ----------

select ok(not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname in ('has_role', 'owns_pet', 'owns_shelter')), 'the helper checks are not callable through the API');

select is((select string_agg(table_name || ' ' || grantee || ' ' || privilege_type, ', ') from information_schema.role_table_grants
  where table_schema = 'public' and grantee in ('anon', 'authenticated') and privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')),
  null, 'no table can be written, emptied or deleted wholesale through the API: writes go through column grants and functions');

-- ---------- Photos ----------
-- The Storage API deletes with this set; plain SQL may not, unless asked to.
set local storage.allow_delete_query = 'true';

select tests.act_as(tests.owner_of(tests.id('s1')));
select lives_ok(format($$ insert into storage.objects (bucket_id, name) values ('pet-photos', '%s/foto.jpg') $$, tests.id('s1')),
  'a shelter uploads to its folder');
select throws_ok(format($$ insert into storage.objects (bucket_id, name) values ('pet-photos', '%s/foto.jpg') $$, tests.id('s2')),
  '42501', null, 'but not to another shelter''s');
reset role;

select tests.act_as(tests.owner_of(tests.id('s2')));
delete from storage.objects where name like tests.id('s1') || '/%';
reset role;
select is((select count(*)::int from storage.objects where name = tests.id('s1') || '/foto.jpg'), 1, 'another shelter cannot delete it');

select tests.act_as(tests.owner_of(tests.id('s1')));
delete from storage.objects where name = tests.id('s1') || '/foto.jpg';
reset role;
select is((select count(*)::int from storage.objects where name = tests.id('s1') || '/foto.jpg'), 0, 'its shelter can');

select * from finish();
rollback;
