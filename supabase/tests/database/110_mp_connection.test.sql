-- A shelter's Mercado Pago connection: when it stops working, and disconnecting it.
begin;
\ir _helpers.psql
select plan(18);

delete from vault.secrets where name = 'payments_secret';
select vault.create_secret('pay-secret-0123456789abcdef0123456789ab', 'payments_secret');

create temp table t (k text primary key, v uuid) on commit drop;
grant all on t to anon, authenticated;
insert into t values ('s1', tests.new_shelter('uno@test.local', 'Patitas')), ('s2', tests.new_shelter('dos@test.local', 'Huellitas'));
update auth.users set email_confirmed_at = now() where email like '%@test.local';
create function tests.id(p text) returns uuid language sql as $$ select v from t where k = p $$;
grant execute on function tests.id(text) to anon, authenticated;
create temp table v (k text primary key, s text) on commit drop;
grant all on v to anon, authenticated;

-- Connects a shelter as mp-connect does, with tokens that last p_secs.
create function tests.connect(p_shelter uuid, p_mp_user text, p_secs int default 15552000) returns void language plpgsql as $$
declare v_state text;
begin
  perform tests.act_as(tests.owner_of(p_shelter));
  v_state := public.start_mp_connect();
  reset role;
  perform public.pay_finish_connect('pay-secret-0123456789abcdef0123456789ab', v_state, p_mp_user, 'ACC-' || p_mp_user, 'REF-' || p_mp_user, p_secs);
end $$;
select tests.connect(tests.id('s1'), '111');
select tests.connect(tests.id('s2'), '222', 3600);
insert into v select 'd', public.pay_new_donation('pay-secret-0123456789abcdef0123456789ab', tests.id('s1'), 1000, 'food', '') ->> 'donation_id';

-- ---------- A checkout that could not be created ----------

select tests.act_as(null);
select throws_ok($$ select public.pay_abandon('wrong-secret-0123456789abcdef01234567', (select s::uuid from v where k = 'd')) $$,
  '42501', null, 'abandoning a donation needs the secret');
select public.pay_abandon('pay-secret-0123456789abcdef0123456789ab', (select s::uuid from v where k = 'd'));
reset role;
select is((select status from public.donations where id = (select s::uuid from v where k = 'd')), 'failed', 'a donation without a checkout is marked failed');

-- ---------- A connection that stops working ----------

select tests.act_as(null);
select throws_ok($$ select public.pay_mark_broken('wrong-secret-0123456789abcdef01234567', tests.id('s1')) $$,
  '42501', null, 'marking a connection broken needs the secret');
select public.pay_mark_broken('pay-secret-0123456789abcdef0123456789ab', tests.id('s1'));
select public.pay_mark_broken('pay-secret-0123456789abcdef0123456789ab', tests.id('s1'));
reset role;
select is((select accepts_donations from public.shelters where id = tests.id('s1')), false, 'a broken connection stops donations');
select is((select count(*)::int from private.outbox where kind = 'mp_disconnected' and to_email = 'uno@test.local'), 1,
  'the shelter is asked to reconnect, once');
select tests.act_as(null);
select throws_ok($$ select public.pay_new_donation('pay-secret-0123456789abcdef0123456789ab', tests.id('s1'), 1000, 'food', '') $$,
  'P0001', 'not_accepting', 'no checkout on a broken connection');
select is((select count(*)::int from public.pay_due_refresh('pay-secret-0123456789abcdef0123456789ab') where shelter_id = tests.id('s1')), 0,
  'nor more refresh attempts');
reset role;
select tests.act_as(tests.owner_of(tests.id('s1')));
select is((public.my_payments() ->> 'broken')::boolean, true, 'the dashboard knows');
reset role;

select tests.connect(tests.id('s1'), '111');
select is((select accepts_donations from public.shelters where id = tests.id('s1')), true, 'reconnecting fixes it');
select tests.act_as(tests.owner_of(tests.id('s1')));
select is((public.my_payments() ->> 'broken')::boolean, false, 'and the dashboard knows that too');
reset role;

-- Tokens that ran out without a refresh.
update public.shelter_payments set token_expires_at = now() - interval '1 minute' where shelter_id = tests.id('s2');
select private.check_mp_accounts();
select is((select accepts_donations from public.shelters where id = tests.id('s2')), false, 'an expired connection counts as broken');
select is((select accepts_donations from public.shelters where id = tests.id('s1')), true, 'a working one stays');

-- ---------- Disconnecting ----------

select tests.act_as(null);
select throws_ok($$ select public.disconnect_my_mp() $$, '42501', null, 'visitors disconnect nothing');
reset role;
select tests.act_as(tests.owner_of(tests.id('s1')));
select public.disconnect_my_mp();
select is((public.my_payments() ->> 'connected')::boolean, false, 'the shelter can disconnect');
reset role;
select is((select accepts_donations from public.shelters where id = tests.id('s1')), false, 'and stops taking donations');
select is((select count(*)::int from vault.secrets where name in ('mp_access:' || tests.id('s1'), 'mp_refresh:' || tests.id('s1'))), 0,
  'its tokens are deleted');
select is((select count(*)::int from public.donations where shelter_id = tests.id('s1')), 1, 'its donations stay');
select is((select count(*)::int from public.shelter_payments where shelter_id = tests.id('s2')), 1, 'other shelters keep their account');

select * from finish();
rollback;
