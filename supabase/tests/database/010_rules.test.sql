-- Who can read and change what. Ported from scripts/check-access.mjs.
-- The rules often block by changing zero rows without an error, so some checks look at the resulting state.
begin;
\ir _helpers.psql
select plan(26);

create temp table t (k text primary key, v uuid) on commit drop;
grant all on t to anon, authenticated;
insert into t values ('s1', tests.new_shelter('uno@test.local', 'Uno')), ('s2', tests.new_shelter('dos@test.local', 'Dos'));
insert into t values ('pet', tests.new_pet((select v from t where k = 's1'))),
  ('adopted', tests.new_pet((select v from t where k = 's1'), 'Adoptado', 'adopted')),
  ('adopter', tests.new_user('adopta@test.local', 'adopter')),
  ('own', tests.new_pet((select v from t where k = 's1'), 'Propio'));
create function tests.id(p text) returns uuid language sql as $$ select v from t where k = p $$;
grant execute on function tests.id(text) to anon, authenticated;

-- ---------- Shelters and pets ----------

select tests.act_as(tests.owner_of(tests.id('s2')));
update public.pets set name = 'Hackeado' where id = tests.id('pet');
select throws_ok($$ insert into public.pets (shelter_id, name, species) values (tests.id('s1'), 'Intruso', 'dog') $$,
  '42501', null, 'shelter 2 cannot add a pet to shelter 1');
select throws_ok($$ update public.shelters set name = 'Hackeado' where id = tests.id('s1') $$, '42501', null,
  'shelters are edited only through save_my_shelter');
reset role;
select is((select name from public.pets where id = tests.id('pet')), 'Firulais', 'shelter 2 cannot edit a pet of shelter 1');
select is((select name from public.shelters where id = tests.id('s1')), 'Uno', 'shelter 2 cannot edit shelter 1');

select tests.act_as(tests.owner_of(tests.id('s1')));
select throws_ok($$ update public.pets set shelter_id = tests.id('s2') where id = tests.id('pet') $$,
  '42501', null, 'shelter 1 cannot move its pet to shelter 2');
update public.pets set name = 'Firu' where id = tests.id('pet');
reset role;
select is((select name from public.pets where id = tests.id('pet')), 'Firu', 'shelter 1 can edit its own pet');

select tests.act_as(null);
select throws_ok($$ update public.pets set name = 'Anónimo' where id = tests.id('pet') $$,
  '42501', null, 'anonymous cannot edit a pet');
reset role;

select tests.act_as(tests.id('adopter'));
select throws_ok($$ select public.save_my_shelter('Falso', '', '', '341', 'Yo', '', '', '') $$, '42501', null, 'adopter cannot create a shelter');
reset role;

select tests.act_as(tests.owner_of(tests.id('s2')));
select throws_ok(format($$ insert into storage.objects (bucket_id, name) values ('pet-photos', '%s/x.jpg') $$, tests.id('s1')),
  '42501', null, 'shelter 2 cannot upload to the photo folder of shelter 1');
select lives_ok(format($$ insert into storage.objects (bucket_id, name) values ('pet-photos', '%s/x.jpg') $$, tests.id('s2')),
  'a shelter can upload to its own photo folder');
reset role;

-- ---------- Profiles ----------

select tests.act_as(tests.id('adopter'));
select is((select count(*)::int from public.profiles), 1, 'users only see their own profile');
select throws_ok($$ update public.profiles set role = 'shelter' $$, '42501', null, 'adopter cannot change their role');
select throws_ok(format($$ insert into public.profiles (id, role, name) values ('%s', 'adopter', 'Otro') $$, tests.owner_of(tests.id('s2'))),
  '42501', null, 'nobody can create a profile for someone else');
reset role;

select tests.act_as(tests.owner_of(tests.id('s2')));
select lives_ok($$ insert into public.profiles (role, name) values ('adopter', 'Dos adopta') $$, 'a shelter login can add an adopter profile');
reset role;

-- ---------- Applications ----------

select tests.act_as(tests.id('adopter'));
select throws_ok($$ insert into public.adoption_requests (pet_id, applicant_name, phone, status)
  values (tests.id('pet'), 'Sofi', '341 555 1234', 'accepted') $$, '42501', null, 'nobody can insert an already accepted request');
select throws_ok($$ insert into public.adoption_requests (pet_id, applicant_name, phone)
  values (tests.id('adopted'), 'Sofi', '341 555 1234') $$, '42501', null, 'an adopted pet cannot be applied for');
insert into public.adoption_requests (pet_id, applicant_name, phone) values (tests.id('pet'), 'Sofi', '341 555 1234');
select throws_ok($$ update public.adoption_requests set status = 'accepted' $$, '42501', null, 'adopter cannot edit the status of their request');
reset role;

insert into t select 'request', id from public.adoption_requests where pet_id = tests.id('pet');
select tests.act_as(tests.owner_of(tests.id('s1')));
select is((select count(*)::int from public.adoption_requests where pet_id = tests.id('pet')), 1, 'shelter 1 sees the request for its pet');
reset role;

select tests.act_as(tests.owner_of(tests.id('s2')));
select is((select count(*)::int from public.adoption_requests), 0, 'shelter 2 cannot see requests for pets of shelter 1');
select throws_ok(format($$ select public.decide_adoption('%s', true) $$, tests.id('request')),
  'P0001', 'not_allowed', 'shelter 2 cannot decide a request of shelter 1');
reset role;

select tests.act_as(tests.owner_of(tests.id('s1')));
insert into public.profiles (role, name) values ('adopter', 'Uno adopta');
select throws_ok($$ insert into public.adoption_requests (pet_id, applicant_name, phone)
  values (tests.id('own'), 'Yo', '341 555 0000') $$, '42501', null, 'a shelter cannot apply for its own pet');
reset role;

-- ---------- Private tables ----------

select tests.act_as(null);
select throws_ok('select * from public.profiles', '42501', null, 'anonymous cannot read profiles');
select throws_ok('select * from public.adoption_requests', '42501', null, 'anonymous cannot read applications');
select throws_ok('select * from public.donations', '42501', null, 'anonymous cannot read donations');
reset role;

select tests.act_as(tests.id('adopter'));
select throws_ok('select * from public.devices', '42501', null, 'signed-in users cannot read devices');
select throws_ok($$ insert into public.feedings (pet_id, donor_name) values (tests.id('pet'), 'Yo') $$,
  '42501', null, 'nobody can insert feedings directly');
reset role;

select * from finish();
rollback;
