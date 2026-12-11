-- Production cleanup: no demo restocking, feeder switched off, donating off, records survive deletes.
begin;
\ir _helpers.psql
select plan(19);

create temp table t (k text primary key, v uuid) on commit drop;
grant all on t to anon, authenticated;
insert into t values ('s1', tests.new_shelter('uno@test.local')), ('s2', tests.new_shelter('dos@test.local'));
insert into t values ('pet', tests.new_pet((select v from t where k = 's1'))),
  ('pet2', tests.new_pet((select v from t where k = 's2'))),
  ('adopter', tests.new_user('adopta@test.local', 'adopter'));
create function tests.id(p text) returns uuid language sql as $$ select v from t where k = p $$;
grant execute on function tests.id(text) to anon, authenticated;

-- ---------- No demo restocking ----------

select is((select count(*)::int from cron.job where jobname = 'restock-shelters'), 0, 'the restocking job is gone');
select hasnt_table('private', 'animals', 'invented animals are gone');
select hasnt_column('public', 'shelters', 'restock_below', 'shelters.restock_below is gone');

-- ---------- Feeder and donating switched off ----------

select ok(not has_function_privilege('anon', 'public.claim_feeding(text)', 'execute')
  and not has_function_privilege('authenticated', 'public.claim_feeding(text)', 'execute'), 'nobody outside can claim feedings');
select ok(not has_function_privilege('anon', 'public.complete_feeding(text, uuid, boolean)', 'execute')
  and not has_function_privilege('authenticated', 'public.complete_feeding(text, uuid, boolean)', 'execute'), 'nobody outside can complete feedings');
select ok(not has_function_privilege('anon', 'public.donate(uuid, int, text)', 'execute')
  and not has_function_privilege('authenticated', 'public.donate(uuid, int, text)', 'execute'), 'donating is off until real payments');

insert into public.devices (shelter_id, name, token_hash) values (tests.id('s2'), 'Comedero', 'hash');
select is((public.donate(tests.id('pet'), 500, 'Ana')) ->> 'outcome', 'fund', 'without a feeder, a donation creates no feeding');
select is((public.donate(tests.id('pet2'), 500, 'Ana')) ->> 'outcome', 'feeding', 'with its own feeder, a donation feeds the pet');

select tests.act_as(null);
select is((select array_agg(s.id) from public.shelters s where public.has_feeder(s)), array[tests.id('s2')],
  'anyone can see which shelters have a feeder');
reset role;

-- ---------- Pets are archived, not deleted ----------

select tests.act_as(tests.owner_of(tests.id('s1')));
select throws_ok($$ delete from public.pets where id = tests.id('pet') $$, '42501', null, 'shelters cannot delete pets');
update public.pets set archived_at = now() where id = tests.id('pet');
select is((select count(*)::int from public.pets where id = tests.id('pet')), 1, 'the shelter still sees its archived pet');
update public.pets set archived_at = now() where id = tests.id('pet2');
reset role;
select is((select archived_at from public.pets where id = tests.id('pet2')), null, 'a shelter cannot archive another shelter''s pet');

select tests.act_as(null);
select is((select count(*)::int from public.pets where id = tests.id('pet')), 0, 'the public does not see archived pets');
reset role;

select tests.act_as(tests.id('adopter'));
select throws_ok($$ insert into public.adoption_requests (pet_id, applicant_name, phone)
  values (tests.id('pet'), 'Sofi', '341 555 1234') $$, '42501', null, 'nobody can apply for an archived pet');
insert into public.adoption_requests (pet_id, applicant_name, phone) values (tests.id('pet2'), 'Sofi', '341 555 1234');
reset role;

-- ---------- Records survive deletes ----------

select throws_ok($$ delete from public.pets where id = tests.id('pet') $$, '23503', null,
  'a pet with donations cannot be deleted, even by the database owner');
select throws_ok($$ delete from public.pets where id = tests.id('pet2') $$, '23503', null,
  'a pet with applications cannot be deleted');
select throws_ok($$ delete from auth.users where id = tests.owner_of(tests.id('s1')) $$, '23503', null,
  'a user who owns a shelter cannot be deleted while the shelter exists');
delete from auth.users where id = tests.id('adopter');
select is((select applicant_id from public.adoption_requests where pet_id = tests.id('pet2')), null,
  'deleting an adopter keeps their applications, without the link to the account');
select is((select count(*)::int from public.donations), 2, 'donations are all still there');

select * from finish();
rollback;
