-- Downloading your data, deleting your account, and forgetting old phone numbers.
begin;
\ir _helpers.psql
select plan(14);

create temp table t (k text primary key, v uuid) on commit drop;
grant all on t to anon, authenticated;
insert into t values ('s1', tests.new_shelter('uno@test.local', 'Patitas')), ('ana', tests.new_user('ana@test.local', 'adopter', 'Ana')),
  ('beto', tests.new_user('beto@test.local', 'adopter', 'Beto'));
create function tests.id(p text) returns uuid language sql as $$ select v from t where k = p $$;
grant execute on function tests.id(text) to anon, authenticated;
insert into t values ('pet', tests.new_pet(tests.id('s1'), 'Bruno')), ('pet2', tests.new_pet(tests.id('s1'), 'Olivia'));

select tests.act_as(tests.id('ana'));
select public.apply_for_pet(tests.id('pet'), 'Ana', '341 555 0001', 'Casa', 'Me encantan los perros');
select public.apply_for_pet(tests.id('pet2'), 'Ana', '341 555 0001', 'Casa', '');
reset role;
select tests.act_as(tests.id('beto'));
select public.apply_for_pet(tests.id('pet'), 'Beto', '341 555 0002', 'Casa', '');
reset role;
select tests.act_as(tests.owner_of(tests.id('s1')));
select public.decide_adoption((select id from public.adoption_requests where applicant_name = 'Ana' and pet_id = tests.id('pet2')), false);
reset role;

-- ---------- Export ----------

select tests.act_as(tests.id('ana'));
select is((select public.export_my_data() -> 'account' ->> 'email'), 'ana@test.local', 'the export has the account');
select is((select jsonb_array_length(public.export_my_data() -> 'applications')), 2, 'and every application');
select is((select public.export_my_data() -> 'applications' -> 0 ->> 'phone'), '341 555 0001', 'with what they wrote');
reset role;

select tests.act_as(tests.owner_of(tests.id('s1')));
select is((select public.export_my_data() -> 'shelter' ->> 'name'), 'Patitas', 'a shelter gets its shelter');
select ok(not (public.export_my_data() -> 'shelter') ? 'owner_id', 'without internal ids of people');
select is((select jsonb_array_length(public.export_my_data() -> 'pets')), 2, 'and its pets');
reset role;

select tests.act_as(null);
select throws_ok($$ select public.export_my_data() $$, '42501', null, 'visitors have nothing to export');
reset role;

-- ---------- Deletion ----------

select tests.act_as(tests.owner_of(tests.id('s1')));
select throws_ok($$ select public.delete_my_account() $$, 'P0001', 'has_shelter', 'an account with a shelter cannot delete itself');
reset role;

select tests.act_as(tests.id('ana'));
select lives_ok($$ select public.delete_my_account() $$, 'an adopter deletes their account');
reset role;
select is((select count(*)::int from auth.users where id = tests.id('ana')), 0, 'the account is gone');
select is((select count(*)::int from public.profiles where id = tests.id('ana')), 0, 'and its profile');
select is((select string_agg(status || ':' || applicant_name || ':' || phone || ':' || message, ', ' order by status)
  from public.adoption_requests where applicant_id is null), 'rejected:Cuenta borrada:-:, withdrawn:Cuenta borrada:-:',
  'its applications stay without personal data, and pending ones are withdrawn');

-- ---------- Old phone numbers ----------

update public.adoption_requests set created_at = now() - interval '13 months';
select private.forget_old_phones();
select is((select phone from public.adoption_requests where applicant_name = 'Beto'), '341 555 0002', 'a pending application keeps its phone');
update public.adoption_requests set status = 'rejected' where applicant_name = 'Beto';
select private.forget_old_phones();
select is((select phone from public.adoption_requests where applicant_name = 'Beto'), '-', 'a year after closing, the phone goes');

select * from finish();
rollback;
