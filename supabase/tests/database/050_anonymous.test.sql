-- Adopters apply without an account: an anonymous session is enough. They can save their applications with an email.
begin;
\ir _helpers.psql
select plan(21);

create temp table t (k text primary key, v uuid) on commit drop;
grant all on t to anon, authenticated;
insert into t values ('s1', tests.new_shelter('uno@test.local'));
insert into t select 'pet' || n, tests.new_pet((select v from t where k = 's1'), 'Perro ' || n) from generate_series(1, 7) n;
insert into t values ('anon', tests.new_anon()), ('anon2', tests.new_anon()), ('real', tests.new_user('real@test.local'));
create function tests.id(p text) returns uuid language sql as $$ select v from t where k = p $$;
grant execute on function tests.id(text) to anon, authenticated;
create function tests.as_anon(p text) returns void language sql as $$ select tests.act_as(tests.id(p), '{"is_anonymous":true}') $$;
grant execute on function tests.as_anon(text) to anon, authenticated;

-- ---------- Applying without an account ----------

select tests.as_anon('anon');
select lives_ok($$ select public.apply_for_pet(tests.id('pet1'), 'Ana', '341 555 0001', 'Casa con patio', 'Hola') $$,
  'an anonymous session can apply');
select is((select role || ': ' || name from public.profiles), 'adopter: Ana', 'applying creates the adopter profile');
select is((select count(*)::int from public.adoption_requests), 1, 'the visitor sees their application');
select throws_ok($$ select public.apply_for_pet(tests.id('pet1'), 'Ana', '341 555 0001', 'Casa', '') $$,
  '23505', null, 'applying twice for the same pet is refused');
select throws_ok($$ select public.save_my_shelter('Falso', '', '', '341', 'Yo', '', '', '') $$, '42501', null,
  'an anonymous session cannot create a shelter');
select throws_ok($$ insert into public.profiles (role, name) values ('shelter', 'Falso') $$, '42501', null,
  'an anonymous session cannot become a shelter');
reset role;

select tests.act_as(null);
select throws_ok($$ select public.apply_for_pet(tests.id('pet2'), 'Ana', '341 555 0001', 'Casa', '') $$, '42501', null,
  'without any session, nobody can apply');
reset role;

-- ---------- Limits ----------

select tests.as_anon('anon');
select lives_ok($$ select public.apply_for_pet(tests.id('pet' || n), 'Ana', '341 555 000' || n, 'Casa', '') from generate_series(2, 5) n $$,
  'up to five applications a day');
select throws_ok($$ select public.apply_for_pet(tests.id('pet6'), 'Ana', '341 555 0099', 'Casa', '') $$, 'P0001', 'too_many',
  'a sixth one the same day is refused');
reset role;

insert into t select k, tests.new_user(k || '@test.local', 'adopter') from unnest(array['b', 'c1', 'c2', 'c3', 'd']) k;
select tests.act_as(tests.id('b'));
select lives_ok($$ select public.apply_for_pet(tests.id('pet6'), 'Bea', '(341) 555-0001', 'Casa', '') $$,
  'another person can use a phone that has only one application');
reset role;
-- The phone 3415550001 now has 2 applications: 3 more people use it on the same day.
select tests.act_as(tests.id('c1'));
select public.apply_for_pet(tests.id('pet7'), 'C', '341-555-0001', 'Casa', '');
reset role;
select tests.act_as(tests.id('c2'));
select public.apply_for_pet(tests.id('pet7'), 'C', '341-555-0001', 'Casa', '');
reset role;
select tests.act_as(tests.id('c3'));
select public.apply_for_pet(tests.id('pet7'), 'C', '341-555-0001', 'Casa', '');
reset role;
select tests.act_as(tests.id('d'));
select throws_ok($$ select public.apply_for_pet(tests.id('pet6'), 'D', '341 5550001', 'Casa', '') $$, 'P0001', 'too_many',
  'a sixth application with the same phone number the same day is refused, however it is written');
reset role;

-- ---------- Saving with an email that already has an account ----------

select tests.as_anon('anon');
create temp table merge_token on commit drop as select public.start_merge() as token;
grant all on merge_token to authenticated;
reset role;
select ok((select length(token) >= 32 from merge_token), 'the anonymous session gets a one-time token');

select tests.act_as(tests.id('real'));
select public.apply_for_pet(tests.id('pet1'), 'Ana Real', '341 555 7777', 'Casa', '');
select throws_ok($$ select public.finish_merge('wrong-token') $$, 'P0001', 'invalid_token', 'a wrong token moves nothing');
select is(public.finish_merge((select token from merge_token)), 4, 'signed in, the token moves the other applications over');
select throws_ok($$ select public.finish_merge((select token from merge_token)) $$, 'P0001', 'invalid_token', 'the token works once');
reset role;
select is((select count(*)::int from public.adoption_requests where applicant_id = tests.id('real')), 5,
  'the account now holds its own application and the moved ones');
select is((select count(*)::int from public.adoption_requests where applicant_id = tests.id('anon')), 1,
  'the one for a pet the account had already applied for stays behind');

select tests.as_anon('anon2');
create temp table old_token on commit drop as select public.start_merge() as token;
grant all on old_token to authenticated;
reset role;
update private.merges set created_at = now() - interval '2 hours';
select tests.act_as(tests.id('real'));
select throws_ok($$ select public.finish_merge((select token from old_token)) $$, 'P0001', 'invalid_token', 'an old token has expired');
reset role;

-- ---------- Cleanup of idle anonymous sessions ----------

insert into t values ('idle', tests.new_anon(now() - interval '31 days')), ('recent', tests.new_anon(now() - interval '2 days'));
update auth.users set created_at = now() - interval '31 days' where id = tests.id('anon');
select is(private.delete_idle_anonymous_users(), 1, 'one idle anonymous session is deleted');
select is((select count(*)::int from auth.users where id = tests.id('idle')), 0, 'the one older than 30 days with no applications');
select is((select count(*)::int from auth.users where id in (tests.id('anon'), tests.id('recent'))), 2,
  'old ones with applications and recent ones stay');

select * from finish();
rollback;
