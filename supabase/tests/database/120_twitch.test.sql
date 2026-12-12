-- Shelters' Twitch channels: connecting with a proven account, going live, and disconnecting.
begin;
\ir _helpers.psql
select plan(16);

delete from vault.secrets where name = 'twitch_secret';
select vault.create_secret('twitch-secret-0123456789abcdef01234567', 'twitch_secret');

create temp table t (k text primary key, v uuid) on commit drop;
grant all on t to anon, authenticated;
insert into t values ('s1', tests.new_shelter('uno@test.local', 'Patitas')), ('s2', tests.new_shelter('dos@test.local', 'Huellitas')),
  ('waiting', tests.new_shelter('tres@test.local', 'Nuevo', 'pending'));
create function tests.id(p text) returns uuid language sql as $$ select v from t where k = p $$;
grant execute on function tests.id(text) to anon, authenticated;
create temp table v (k text primary key, s text) on commit drop;
grant all on v to anon, authenticated;

-- ---------- Connecting ----------

select tests.act_as(tests.owner_of(tests.id('waiting')));
select throws_ok($$ select public.start_twitch_connect() $$, '42501', null, 'a shelter waiting for review cannot connect Twitch');
reset role;
select tests.act_as(tests.owner_of(tests.id('s1')));
insert into v values ('state', public.start_twitch_connect());
reset role;
select tests.act_as(tests.owner_of(tests.id('s2')));
insert into v values ('state2', public.start_twitch_connect());
reset role;

select tests.act_as(null);
select throws_ok($$ select public.stream_finish_connect('wrong-secret-0123456789abcdef0123456', (select s from v where k = 'state'), '42', 'Patitas_TV', false) $$,
  '42501', null, 'finishing needs the secret');
select throws_ok($$ select public.stream_finish_connect('twitch-secret-0123456789abcdef01234567', 'made-up', '42', 'patitas_tv', false) $$,
  'P0001', 'invalid_state', 'and a state the shelter started');
select is(public.stream_finish_connect('twitch-secret-0123456789abcdef01234567', (select s from v where k = 'state'), '42', 'Patitas_TV', true),
  tests.id('s1'), 'Twitch sign-in proves the channel');
select throws_ok($$ select public.stream_finish_connect('twitch-secret-0123456789abcdef01234567', (select s from v where k = 'state2'), '42', 'patitas_tv', false) $$,
  'P0001', 'account_in_use', 'one channel belongs to one shelter');
select is((select twitch_login || ':' || (live_since is not null) from public.shelters where id = tests.id('s1')), 'patitas_tv:true',
  'visitors see the channel, and that it is live');
select throws_ok($$ select twitch_user_id from private.twitch_accounts $$, '42501', null, 'the account itself stays private');
reset role;

select tests.act_as(tests.owner_of(tests.id('s1')));
select throws_ok($$ update public.shelters set twitch_login = 'otro' where id = public.my_shelter_id() $$,
  '42501', null, 'a shelter cannot point its page at any channel by hand');
reset role;

-- ---------- Going live ----------

select tests.act_as(null);
select throws_ok($$ select public.stream_set_live('nope', '42', false) $$, '42501', null, 'live updates need the secret');
select public.stream_set_live('twitch-secret-0123456789abcdef01234567', '42', false);
reset role;
select is((select live_since from public.shelters where id = tests.id('s1')), null, 'the stream ends');
select tests.act_as(null);
select public.stream_set_live('twitch-secret-0123456789abcdef01234567', '42', true);
reset role;
update public.shelters set live_since = now() - interval '1 hour' where id = tests.id('s1');
select tests.act_as(null);
select public.stream_set_live('twitch-secret-0123456789abcdef01234567', '42', true);
select public.stream_set_live('twitch-secret-0123456789abcdef01234567', '999', true);
reset role;
select ok((select live_since < now() - interval '59 minutes' from public.shelters where id = tests.id('s1')), 'a repeated notice keeps when it started');
select is((select count(*)::int from public.shelters where live_since is not null), 1, 'an unknown channel changes nothing');

-- ---------- Disconnecting ----------

select tests.act_as(null);
select throws_ok($$ select public.disconnect_my_twitch() $$, '42501', null, 'visitors disconnect nothing');
reset role;
select tests.act_as(tests.owner_of(tests.id('s1')));
select public.disconnect_my_twitch();
reset role;
select is((select coalesce(twitch_login, '-') || ':' || (live_since is null) from public.shelters where id = tests.id('s1')), '-:true',
  'disconnecting takes the channel off the page');
select is((select count(*)::int from private.twitch_accounts), 0, 'and forgets the account');
select tests.act_as(null);
select public.stream_set_live('twitch-secret-0123456789abcdef01234567', '42', true);
reset role;
select is((select count(*)::int from public.shelters where live_since is not null), 0, 'later notices for it are ignored');

select * from finish();
rollback;
