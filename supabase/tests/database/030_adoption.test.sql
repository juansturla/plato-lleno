-- The shelter decides every adoption. Applying only sends a request.
begin;
\ir _helpers.psql
select plan(15);

create temp table t (k text primary key, v uuid) on commit drop;
grant all on t to anon, authenticated;
insert into t values ('s1', tests.new_shelter('uno@test.local'));
insert into t values ('pet', tests.new_pet((select v from t where k = 's1'))),
  ('busy', tests.new_pet((select v from t where k = 's1'), 'Ocupado', 'in_process')),
  ('ana', tests.new_user('ana@test.local', 'adopter')), ('beto', tests.new_user('beto@test.local', 'adopter'));
create function tests.id(p text) returns uuid language sql as $$ select v from t where k = p $$;
grant execute on function tests.id(text) to anon, authenticated;
create function tests.request(p_pet text, p_who text) returns uuid language sql security definer as $$
  select id from public.adoption_requests where pet_id = tests.id(p_pet) and applicant_id = tests.id(p_who)
$$;
grant execute on function tests.request(text, text) to anon, authenticated;

-- ---------- Applying ----------

select tests.act_as(tests.id('ana'));
insert into public.adoption_requests (pet_id, applicant_name, phone) values (tests.id('pet'), 'Ana', '341 555 0001');
reset role;
select tests.act_as(tests.id('beto'));
insert into public.adoption_requests (pet_id, applicant_name, phone) values (tests.id('pet'), 'Beto', '341 555 0002');
select lives_ok($$ insert into public.adoption_requests (pet_id, applicant_name, phone) values (tests.id('busy'), 'Beto', '341 555 0002') $$,
  'people can still apply while a shelter is talking to someone');
reset role;

select is((select status from public.pets where id = tests.id('pet')), 'available', 'applying does not adopt the pet');
select is((select array_agg(status) from public.adoption_requests where pet_id = tests.id('pet')), array['pending', 'pending'],
  'both applications wait for the shelter');

-- ---------- Withdrawing ----------

select tests.act_as(tests.id('ana'));
select throws_ok(format($$ select public.withdraw_application('%s') $$, tests.request('busy', 'beto')),
  'P0001', 'not_allowed', 'nobody can withdraw someone else''s application');
reset role;

select tests.act_as(tests.id('beto'));
select lives_ok(format($$ select public.withdraw_application('%s') $$, tests.request('busy', 'beto')),
  'an applicant can withdraw a pending application');
reset role;
select is((select status from public.adoption_requests where id = tests.request('busy', 'beto')), 'withdrawn', 'it is marked withdrawn');

select tests.act_as(tests.owner_of(tests.id('s1')));
select throws_ok(format($$ select public.decide_adoption('%s', true) $$, tests.request('busy', 'beto')),
  'P0001', 'already_decided', 'a withdrawn application cannot be accepted');

-- ---------- Deciding ----------

update public.pets set status = 'in_process' where id = tests.id('pet');
reset role;
select is((select status from public.pets where id = tests.id('pet')), 'in_process', 'the shelter can mark a pet as in progress');

select tests.act_as(tests.owner_of(tests.id('s1')));
select lives_ok(format($$ select public.decide_adoption('%s', true) $$, tests.request('pet', 'ana')),
  'the shelter accepts one application');
reset role;
select is((select status from public.pets where id = tests.id('pet')), 'adopted', 'accepting adopts the pet');
select is((select status from public.adoption_requests where id = tests.request('pet', 'ana')), 'accepted', 'the chosen application is accepted');
select is((select status from public.adoption_requests where id = tests.request('pet', 'beto')), 'rejected', 'the others are rejected');

select tests.act_as(tests.owner_of(tests.id('s1')));
select throws_ok(format($$ select public.decide_adoption('%s', true) $$, tests.request('pet', 'beto')),
  'P0001', 'already_adopted', 'an adopted pet cannot be accepted again');
reset role;

select tests.act_as(tests.id('ana'));
select throws_ok(format($$ select public.withdraw_application('%s') $$, tests.request('pet', 'ana')),
  'P0001', 'not_allowed', 'a decided application cannot be withdrawn');
reset role;
select tests.act_as(tests.id('beto'));
select throws_ok($$ insert into public.adoption_requests (pet_id, applicant_name, phone) values (tests.id('busy'), 'Beto', '341 555 0002') $$,
  '23505', null, 'applying twice for the same pet is refused');
reset role;

select * from finish();
rollback;
