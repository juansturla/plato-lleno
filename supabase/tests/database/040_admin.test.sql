-- Shelters need an admin's approval. Admins act only with MFA, and every action is logged.
begin;
\ir _helpers.psql
select plan(51);

create temp table t (k text primary key, v uuid) on commit drop;
grant all on t to anon, authenticated;
insert into t values ('new', tests.new_shelter('nuevo@test.local', 'Nuevo', 'pending')), ('ok', tests.new_shelter('ok@test.local', 'Aprobado')),
  ('admin', tests.new_user('admin@test.local')), ('adopter', tests.new_user('adopta@test.local', 'adopter'));
insert into t values ('pet', tests.new_pet((select v from t where k = 'ok')));
insert into private.admins (user_id) values ((select v from t where k = 'admin'));
create function tests.id(p text) returns uuid language sql as $$ select v from t where k = p $$;
grant execute on function tests.id(text) to anon, authenticated;
create function tests.as_admin() returns void language sql as $$ select tests.act_as(tests.id('admin'), '{"aal":"aal2"}') $$;
grant execute on function tests.as_admin() to anon, authenticated;

-- ---------- A new shelter waits for review ----------

select is((select status from public.shelters where id = tests.id('new')), 'pending', 'a test shelter can start pending');
select tests.act_as(tests.new_user('otro@test.local', 'shelter'));
select public.save_my_shelter('Recién creado', '', '', '341', 'Yo', '', '', '');
reset role;
select is((select status from public.shelters where name = 'Recién creado'), 'pending', 'a shelter created by its owner starts pending');

select tests.act_as(null);
select is((select count(*)::int from public.shelters where id = tests.id('new')), 0, 'the public does not see a pending shelter');
select is((select count(*)::int from public.shelters where id = tests.id('ok')), 1, 'the public sees an approved shelter');
reset role;

select tests.act_as(tests.owner_of(tests.id('new')));
select is((select count(*)::int from public.shelters where id = tests.id('new')), 1, 'the owner sees their pending shelter');
select throws_ok($$ insert into public.pets (shelter_id, name, species) values (tests.id('new'), 'Antes', 'dog') $$,
  '42501', null, 'a pending shelter cannot add pets');
select throws_ok(format($$ insert into storage.objects (bucket_id, name) values ('pet-photos', '%s/x.jpg') $$, tests.id('new')),
  '42501', null, 'a pending shelter cannot upload photos');
select throws_ok($$ update public.shelters set status = 'approved' $$, '42501', null, 'an owner cannot approve their own shelter');
select is(public.save_my_shelter('Nuevo', '', '', '341', 'Marta', 'Calle 1', '@nuevo', '20-1-1'), tests.id('new'),
  'saving again edits the same shelter');
select is((select contact_name from public.shelter_details where shelter_id = tests.id('new')), 'Marta', 'the owner reads their details for review');
reset role;
select tests.act_as(tests.id('adopter'));
select is((select count(*)::int from public.shelter_details), 0, 'nobody else reads a shelter''s details');
reset role;

-- ---------- Admins ----------

select tests.act_as(tests.id('admin'));
select is(public.my_admin_status(), 'needs_mfa', 'an admin without MFA is told to use it');
select throws_ok(format($$ select public.review_shelter('%s', 'approve', null) $$, tests.id('new')),
  'P0001', 'not_allowed', 'an admin without MFA cannot act');
reset role;

select tests.act_as(tests.id('adopter'), '{"aal":"aal2"}');
select is(public.my_admin_status(), 'none', 'other users are not admins');
select throws_ok(format($$ select public.review_shelter('%s', 'approve', null) $$, tests.id('new')),
  'P0001', 'not_allowed', 'a non-admin cannot approve a shelter');
select is((select count(*)::int from public.admin_actions), 0, 'non-admins see nothing in the audit log');
select is((select count(*)::int from public.admin_shelters('pending')), 0, 'non-admins get no shelters to review');
reset role;

select tests.as_admin();
select is(public.my_admin_status(), 'ok', 'an admin with MFA can act');
select is((select array_agg(name order by name) from public.admin_shelters('pending')), array['Nuevo', 'Recién creado'], 'the admin sees the pending queue');
select is((select owner_email from public.admin_shelters('pending') where name = 'Nuevo'), 'nuevo@test.local', 'with the owner''s email');
select throws_ok(format($$ select public.review_shelter('%s', 'reject', '') $$, tests.id('new')),
  'P0001', 'note_required', 'rejecting needs a reason');
select lives_ok(format($$ select public.review_shelter('%s', 'reject', 'Falta el teléfono') $$, tests.id('new')), 'an admin rejects with a reason');
reset role;
select is((select status || ': ' || review_note from public.shelters where id = tests.id('new')), 'rejected: Falta el teléfono',
  'the shelter is rejected with the reason');

select tests.act_as(tests.owner_of(tests.id('new')));
select lives_ok('select public.resubmit_shelter()', 'the owner corrects and resubmits');
reset role;
select is((select status from public.shelters where id = tests.id('new')), 'pending', 'it is pending again');

select tests.as_admin();
select lives_ok(format($$ select public.review_shelter('%s', 'approve', null) $$, tests.id('new')), 'an admin approves');
reset role;
select is((select status from public.shelters where id = tests.id('new')), 'approved', 'the shelter is approved');
select is((select reviewed_by from public.shelter_details where shelter_id = tests.id('new')), tests.id('admin'), 'with who approved it');
select is((select review_note from public.shelters where id = tests.id('new')), null, 'approving clears the rejection reason');

select tests.act_as(tests.owner_of(tests.id('new')));
select lives_ok($$ insert into public.pets (shelter_id, name, species) values (tests.id('new'), 'Después', 'dog') $$,
  'an approved shelter adds pets');
reset role;

-- ---------- Suspending ----------

select tests.as_admin();
select lives_ok(format($$ select public.review_shelter('%s', 'suspend', 'Denuncias') $$, tests.id('ok')), 'an admin suspends a shelter');
reset role;
select tests.act_as(null);
select is((select count(*)::int from public.pets where shelter_id = tests.id('ok')), 0, 'a suspended shelter''s pets leave the site');
reset role;
select tests.act_as(tests.id('adopter'));
select throws_ok($$ insert into public.adoption_requests (pet_id, applicant_name, phone) values (tests.id('pet'), 'Sofi', '341 555 1234') $$,
  '42501', null, 'nobody can apply to a suspended shelter''s pet');
reset role;
select tests.as_admin();
select lives_ok(format($$ select public.review_shelter('%s', 'restore', null) $$, tests.id('ok')), 'an admin restores a shelter');

select lives_ok(format($$ select public.set_pet_hidden('%s', true, 'Foto ajena') $$, tests.id('pet')), 'an admin hides a pet');
reset role;
select tests.act_as(null);
select is((select count(*)::int from public.pets where id = tests.id('pet')), 0, 'a hidden pet leaves the site');
reset role;
select tests.act_as(tests.owner_of(tests.id('ok')));
select throws_ok($$ update public.pets set hidden_at = null $$, '42501', null, 'a shelter cannot unhide its pet');
reset role;
select tests.as_admin();
select lives_ok(format($$ select public.set_pet_hidden('%s', false, null) $$, tests.id('pet')), 'an admin shows it again');

select lives_ok(format($$ select public.set_user_suspended('%s', true, 'Spam') $$, tests.id('adopter')), 'an admin suspends a user');
reset role;
select isnt((select banned_until from auth.users where id = tests.id('adopter')), null, 'a suspended user cannot sign in again');
select tests.act_as(tests.id('adopter'));
select throws_ok($$ insert into public.adoption_requests (pet_id, applicant_name, phone) values (tests.id('pet'), 'Sofi', '341 555 1234') $$,
  '42501', null, 'a suspended user cannot apply, even with a session still open');
reset role;

-- ---------- Reports ----------

select tests.act_as(null);
select lives_ok(format($$ select public.report('pet', '%s', 'Este perro es mío') $$, tests.id('pet')), 'anyone can report a pet');
reset role;
select tests.as_admin();
select is((select count(*)::int from public.reports where resolved_at is null), 1, 'the admin sees open reports');
select lives_ok(format($$ select public.resolve_report('%s', 'Hablado con el refugio') $$, (select id from public.reports limit 1)),
  'an admin resolves a report');
select is((select count(*)::int from public.admin_actions), 8, 'every admin action is logged');
select is((public.admin_stats() -> 'shelters' ->> 'approved')::int, 2, 'the dashboard counts shelters by status');
select is((select count(*)::int from public.admin_find_users('adopta@test') where email = 'adopta@test.local'), 1, 'the admin finds users by email');
reset role;

-- ---------- Spam ----------

select tests.act_as(tests.new_user('spam@test.local', 'adopter'));
insert into public.adoption_requests (pet_id, applicant_name, phone) values (tests.id('pet'), 'Spam', '000');
reset role;
insert into t select 'spam', id from public.adoption_requests where applicant_name = 'Spam';
select tests.act_as(tests.owner_of(tests.id('new')));
select throws_ok(format($$ select public.mark_spam('%s') $$, tests.id('spam')), 'P0001', 'not_allowed',
  'a shelter cannot mark another shelter''s application as spam');
reset role;
select tests.act_as(tests.owner_of(tests.id('ok')));
select lives_ok(format($$ select public.mark_spam('%s') $$, tests.id('spam')), 'a shelter marks an application as spam');
reset role;
select is((select status from public.adoption_requests where id = tests.id('spam')), 'rejected', 'the spam application is rejected');
select is((select reason from public.reports where target_id = tests.id('spam')), 'Spam: Spam, 000', 'and reported with the phone number');

select * from finish();
rollback;
