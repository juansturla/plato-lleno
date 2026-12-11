-- Email notices: what goes in the outbox, to whom, and who can take it out.
begin;
\ir _helpers.psql
select plan(22);

-- The secret the Edge Function shares with the database, for this test only.
delete from vault.secrets where name = 'send_emails_secret';
select vault.create_secret('test-secret-0123456789abcdef0123456789', 'send_emails_secret');

create temp table t (k text primary key, v uuid) on commit drop;
grant all on t to anon, authenticated;
insert into t values ('admin', tests.new_user('adm@test.local')), ('s1', tests.new_shelter('uno@test.local', 'Patitas', 'pending')),
  ('ana', tests.new_user('ana@test.local', 'adopter', 'Ana')), ('beto', tests.new_user('beto@test.local', 'adopter', 'Beto')),
  ('nueva', tests.new_user('nueva@test.local', 'adopter', 'Nueva')), ('anon', tests.new_anon());
create function tests.id(p text) returns uuid language sql as $$ select v from t where k = p $$;
grant execute on function tests.id(text) to anon, authenticated;
create function tests.sent_to(p_email text, p_kind text) returns int language sql as $$
  select count(*)::int from private.outbox where to_email = p_email and kind = p_kind
$$;
-- Confirmed emails, except for the account that never confirmed.
update auth.users set email_confirmed_at = now() where email like '%@test.local' and email <> 'nueva@test.local';
delete from private.admins;
insert into private.admins (user_id) values (tests.id('admin'));
delete from private.outbox;

-- ---------- Shelters ----------

insert into t values ('s2', tests.new_shelter('dos@test.local', 'Huellitas', 'pending'));
update auth.users set email_confirmed_at = now() where email = 'dos@test.local';
select is(tests.sent_to('adm@test.local', 'shelter_waiting'), 1, 'admins hear about a new shelter waiting for review');

select tests.act_as(tests.id('admin'), '{"aal":"aal2"}');
select public.review_shelter(tests.id('s1'), 'approve', '');
select public.review_shelter(tests.id('s2'), 'reject', 'Falta el teléfono');
reset role;
select is((select data ->> 'status' from private.outbox where to_email = 'uno@test.local' and kind = 'shelter_reviewed'), 'approved',
  'the shelter hears it was approved');
select is((select data ->> 'note' from private.outbox where to_email = 'dos@test.local' and kind = 'shelter_reviewed'), 'Falta el teléfono',
  'a rejection carries the admin note');

select tests.act_as(tests.owner_of(tests.id('s2')));
select public.resubmit_shelter();
reset role;
select is((select count(*)::int from private.outbox where kind = 'shelter_waiting' and (data ->> 'again')::boolean), 1,
  'admins hear when a shelter sends its changes');

-- ---------- Applications ----------

insert into t values ('pet', tests.new_pet(tests.id('s1'), 'Bruno')), ('pet2', tests.new_pet(tests.id('s1'), 'Olivia'));
select tests.act_as(tests.id('ana'));
select public.apply_for_pet(tests.id('pet'), 'Ana', '341 555 0001', 'Casa', '');
reset role;
select tests.act_as(tests.id('beto'));
select public.apply_for_pet(tests.id('pet'), 'Beto', '341 555 0002', 'Casa', '');
select public.apply_for_pet(tests.id('pet2'), 'Beto', '341 555 0002', 'Casa', '');
reset role;
select tests.act_as(tests.id('anon'), '{"is_anonymous":true}');
select public.apply_for_pet(tests.id('pet'), 'Visitante', '341 555 0003', 'Casa', '');
reset role;
select tests.act_as(tests.id('nueva'));
select public.apply_for_pet(tests.id('pet'), 'Nueva', '341 555 0004', 'Casa', '');
reset role;

select is(tests.sent_to('uno@test.local', 'application_received'), 5, 'the shelter hears about each application');
select is((select data from private.outbox where kind = 'application_received' and data ->> 'applicant' = 'Ana'),
  '{"pet": "Bruno", "applicant": "Ana", "shelter": "Patitas"}'::jsonb, 'the notice names the pet and the applicant, never the phone');

select tests.act_as(tests.owner_of(tests.id('s1')));
select public.mark_spam((select id from public.adoption_requests where applicant_name = 'Beto' and pet_id = tests.id('pet2')));
select public.decide_adoption((select id from public.adoption_requests where applicant_name = 'Ana'), true);
reset role;

select is((select data ->> 'status' from private.outbox where to_email = 'ana@test.local' and kind = 'application_decided'), 'accepted',
  'the applicant hears they were accepted');
select is((select (data ->> 'adopted_by_other')::boolean from private.outbox where to_email = 'beto@test.local' and kind = 'application_decided'), true,
  'the others hear the pet found a family');
select is(tests.sent_to('beto@test.local', 'application_decided'), 1, 'an application marked as spam sends nothing');
select is(tests.sent_to('nueva@test.local', 'application_decided'), 0, 'an unconfirmed email gets nothing');
select is((select count(*)::int from private.outbox where kind = 'application_decided'), 2, 'an anonymous visitor gets nothing');

select tests.act_as(tests.id('ana'));
select throws_ok($$ select * from private.outbox $$, '42501', null, 'users cannot read the outbox');
reset role;

-- ---------- Delivery ----------

select min(id) as first_id, max(id) as last_id from private.outbox \gset

select tests.act_as(null);
select throws_ok($$ select * from private.outbox $$, '42501', null, 'visitors cannot read the outbox');
select throws_ok($$ select * from public.claim_outbox('wrong-secret-0123456789abcdef0123456789') $$, '42501', null,
  'claiming needs the secret');
select throws_ok($$ select * from public.claim_outbox('') $$, '42501', null, 'an empty secret is refused');
select throws_ok($$ select private.kick_emails() $$, '42501', null, 'visitors cannot wake the sender');
select is((select count(*)::int from public.claim_outbox('test-secret-0123456789abcdef0123456789', 3)), 3,
  'the sender claims a batch');
select is((select count(*)::int from public.claim_outbox('test-secret-0123456789abcdef0123456789', 50)), 8,
  'the next claim takes only what is left');
select is((select count(*)::int from public.claim_outbox('test-secret-0123456789abcdef0123456789', 50)), 0,
  'a claimed notice is not handed out twice');
select lives_ok(format('select public.finish_outbox(%L, %s)', 'test-secret-0123456789abcdef0123456789', :first_id),
  'the sender marks a notice as sent');
reset role;
select is((select count(*)::int from private.outbox where sent_at is not null), 1, 'a sent notice is marked');

select tests.act_as(null);
select public.finish_outbox('test-secret-0123456789abcdef0123456789', :last_id, 'sender answered 500');
reset role;
update private.outbox set claimed_at = now() - interval '10 minutes' where last_error is not null;
select tests.act_as(null);
select is((select count(*)::int from public.claim_outbox('test-secret-0123456789abcdef0123456789', 50)), 1,
  'a failed notice is tried again later');
reset role;

select * from finish();
rollback;
