-- Mercado Pago: connecting an account, the suggested fee, and donations that count only once paid.
begin;
\ir _helpers.psql
select plan(25);

delete from vault.secrets where name = 'payments_secret';
select vault.create_secret('pay-secret-0123456789abcdef0123456789ab', 'payments_secret');

create temp table t (k text primary key, v uuid) on commit drop;
grant all on t to anon, authenticated;
insert into t values ('s1', tests.new_shelter('uno@test.local', 'Patitas')), ('s2', tests.new_shelter('dos@test.local', 'Huellitas')),
  ('waiting', tests.new_shelter('tres@test.local', 'Nuevo', 'pending'));
create function tests.id(p text) returns uuid language sql as $$ select v from t where k = p $$;
grant execute on function tests.id(text) to anon, authenticated;
insert into t values ('pet', tests.new_pet(tests.id('s1'), 'Bruno')), ('pet2', tests.new_pet(tests.id('s2'), 'Olivia'));
create temp table v (k text primary key, s text) on commit drop;
grant all on v to anon, authenticated;

-- ---------- Connecting ----------

select tests.act_as(tests.owner_of(tests.id('waiting')));
select throws_ok($$ select public.start_mp_connect() $$, '42501', null, 'a shelter waiting for review cannot connect');
reset role;

select tests.act_as(tests.owner_of(tests.id('s1')));
insert into v values ('state', public.start_mp_connect());
reset role;

select tests.act_as(null);
select throws_ok($$ select public.pay_finish_connect('wrong-secret-0123456789abcdef01234567', (select s from v where k = 'state'), '111', 'ACC', 'REF', 15552000) $$,
  '42501', null, 'finishing needs the secret');
select throws_ok($$ select public.pay_finish_connect('pay-secret-0123456789abcdef0123456789ab', 'made-up', '111', 'ACC', 'REF', 15552000) $$,
  'P0001', 'invalid_state', 'and a state the shelter started');
select is(public.pay_finish_connect('pay-secret-0123456789abcdef0123456789ab', (select s from v where k = 'state'), '111', 'ACC-1', 'REF-1', 15552000),
  tests.id('s1'), 'the state leads to its shelter');
select throws_ok($$ select public.pay_finish_connect('pay-secret-0123456789abcdef0123456789ab', (select s from v where k = 'state'), '111', 'ACC', 'REF', 15552000) $$,
  'P0001', 'invalid_state', 'a state works once');
reset role;

select is((select decrypted_secret from vault.decrypted_secrets where name = 'mp_access:' || tests.id('s1')), 'ACC-1', 'the token is kept in Vault');
select is((select accepts_donations from public.shelters where id = tests.id('s1')), true, 'the shelter now takes donations');
select is((select fee_percent from public.shelter_payments where shelter_id = tests.id('s1')), 0.00, 'a small shelter starts with no fee');

select tests.act_as(tests.owner_of(tests.id('s2')));
insert into v values ('state2', public.start_mp_connect());
reset role;
select tests.act_as(null);
select throws_ok($$ select public.pay_finish_connect('pay-secret-0123456789abcdef0123456789ab', (select s from v where k = 'state2'), '111', 'A', 'R', 100) $$,
  'P0001', 'account_in_use', 'one Mercado Pago account belongs to one shelter');
reset role;

select tests.act_as(null);
select throws_ok($$ select mp_user_id from public.shelter_payments $$, '42501', null, 'visitors see no accounts');
select throws_ok($$ select public.pay_token_for('nope', '111') $$, '42501', null, 'tokens need the secret');
reset role;
select tests.act_as(tests.owner_of(tests.id('s2')));
select is((select count(*)::int from public.shelter_payments), 0, 'a shelter sees only its own account');
reset role;

-- ---------- Donations ----------

select tests.act_as(null);
select throws_ok($$ select public.pay_new_donation('pay-secret-0123456789abcdef0123456789ab', tests.id('s2'), null, 1000, 'food', '') $$,
  'P0001', 'not_accepting', 'a shelter without an account takes no donations');
select throws_ok($$ select public.pay_new_donation('pay-secret-0123456789abcdef0123456789ab', tests.id('s1'), tests.id('pet2'), 1000, 'food', '') $$,
  'P0001', 'not_accepting', 'nor for another shelter''s pet');
select throws_ok($$ select public.pay_new_donation('pay-secret-0123456789abcdef0123456789ab', tests.id('s1'), null, 50, 'food', '') $$,
  'P0001', 'bad_amount', 'the amount has a floor');
insert into v select 'donation', public.pay_new_donation('pay-secret-0123456789abcdef0123456789ab', tests.id('s1'), tests.id('pet'), 150000, 'treatment', 'Ana') ->> 'donation_id';
reset role;
select is((select status || ':' || purpose || ':' || fee_amount from public.donations), 'pending:treatment:0', 'a donation starts pending');
select is((select donated::int from public.impact_stats() where shelter_id = tests.id('s1')), 0, 'and does not count yet');

select tests.act_as(null);
select public.pay_update('pay-secret-0123456789abcdef0123456789ab', (select s::uuid from v where k = 'donation'), 'PAY-1', '999', 'approved', 150000);
reset role;
select is((select status from public.donations), 'pending', 'a payment to another account is ignored');
select tests.act_as(null);
select public.pay_update('pay-secret-0123456789abcdef0123456789ab', (select s::uuid from v where k = 'donation'), 'PAY-1', '111', 'approved', 100);
reset role;
select is((select status from public.donations), 'pending', 'so is a payment of another amount');
select tests.act_as(null);
select public.pay_update('pay-secret-0123456789abcdef0123456789ab', (select s::uuid from v where k = 'donation'), 'PAY-1', '111', 'approved', 150000);
reset role;
select is((select status || ':' || mp_payment_id from public.donations), 'approved:PAY-1', 'Mercado Pago confirms it');
select is((select donated::int from public.impact_stats() where shelter_id = tests.id('s1')), 150000, 'now it counts');

-- ---------- The suggested fee ----------

select tests.act_as(tests.owner_of(tests.id('s1')));
select is((public.my_payments() ->> 'suggested_percent')::numeric, 2.00, 'over ARS 100.000 a month, 2% is suggested');
select is((public.my_payments() ->> 'fee_percent')::numeric, 0.00, 'but nothing changes without the shelter');
select public.set_my_fee(2);
select throws_ok($$ select public.set_my_fee(11) $$, 'P0001', 'bad_fee', 'the fee stays between 0 and 10%');
reset role;
select tests.act_as(null);
insert into v select 'd2', public.pay_new_donation('pay-secret-0123456789abcdef0123456789ab', tests.id('s1'), null, 10000, 'food', '') ->> 'donation_id';
select public.pay_update('pay-secret-0123456789abcdef0123456789ab', (select s::uuid from v where k = 'd2'), 'PAY-2', '111', 'refunded', 10000);
reset role;
select is((select fee_amount || ':' || status from public.donations where id = (select s::uuid from v where k = 'd2')), '200:refunded',
  'the fee is set when donating, and a refund takes the donation out');

select * from finish();
rollback;
