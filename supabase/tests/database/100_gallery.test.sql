-- The gallery: pets in list order (open first, adopted last, newest first), paged by the database.
begin;
\ir _helpers.psql
select plan(4);

create temp table t (k text primary key, v uuid) on commit drop;
grant all on t to anon, authenticated;
insert into t values ('s', tests.new_shelter('uno@test.local', 'Patitas'));
insert into t select 'adopted', tests.new_pet(v, 'Adoptado', 'adopted') from t where k = 's';
insert into t select 'treated', tests.new_pet(v, 'Tratado', 'in_treatment') from t where k = 's';
insert into t select 'talking', tests.new_pet(v, 'Charlando', 'in_process') from t where k = 's';
insert into t select 'old', tests.new_pet(v, 'Viejo') from t where k = 's';
insert into t select 'new', tests.new_pet(v, 'Nuevo') from t where k = 's';
update public.pets set created_at = now() - interval '2 days' where id = (select v from t where k = 'old');

select tests.act_as(null);
select results_eq(
  $$ select name from public.pets order by list_rank, created_at desc $$,
  $$ values ('Nuevo'), ('Viejo'), ('Charlando'), ('Tratado'), ('Adoptado') $$,
  'visitors see open pets first, newest first, and adopted ones last');
select results_eq(
  $$ select name from public.pets order by list_rank, created_at desc limit 2 offset 2 $$,
  $$ values ('Charlando'), ('Tratado') $$,
  'pages follow the same order');
reset role;

select throws_ok($$ update public.pets set list_rank = 0 $$, '428C9', null, 'the rank follows the status and cannot be set');
select ok(exists (select 1 from pg_indexes where tablename = 'pets' and indexdef like '%(list_rank, created_at DESC)%'),
  'the gallery order has an index');

select * from finish();
rollback;
