-- The gallery pages through pets in the database, so it needs their list order as a column:
-- open pets first, then in conversation, in treatment, and adopted last. Newest first within each.
alter table public.pets add column list_rank smallint generated always as (
  case status when 'available' then 0 when 'in_process' then 1 when 'in_treatment' then 2 else 3 end) stored;
create index on public.pets (list_rank, created_at desc);
