-- The shelter decides every adoption: applying only sends a request (undoes 20261210200000_instant_adoption).
-- Pets can be "in progress" while the shelter talks to someone, and applicants can withdraw.

drop trigger adopt_on_request on public.adoption_requests;
drop function public.adopt_on_request();

alter table public.pets drop constraint pets_status_check,
  add constraint pets_status_check check (status in ('available', 'in_process', 'in_treatment', 'adopted'));
alter table public.adoption_requests drop constraint adoption_requests_status_check,
  add constraint adoption_requests_status_check check (status in ('pending', 'accepted', 'rejected', 'withdrawn'));

drop policy "adopters apply" on public.adoption_requests;
create policy "adopters apply" on public.adoption_requests for insert to authenticated
  with check (
    applicant_id = (select auth.uid()) and public.has_role('adopter') and not public.owns_pet(pet_id)
    and exists (select 1 from public.pets p
                where p.id = pet_id and p.status in ('available', 'in_process') and p.archived_at is null));

create function public.withdraw_application(p_request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.adoption_requests set status = 'withdrawn'
    where id = p_request_id and applicant_id = (select auth.uid()) and status = 'pending';
  if not found then raise exception 'not_allowed'; end if;
end $$;
revoke execute on function public.withdraw_application(uuid) from public, anon;
grant execute on function public.withdraw_application(uuid) to authenticated;
