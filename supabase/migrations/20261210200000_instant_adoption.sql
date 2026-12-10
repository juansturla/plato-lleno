-- Adoptions need no confirmation: the first request for an available pet adopts it.

create function public.adopt_on_request() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_status text;
begin
  -- Two people at once: the second waits here, then finds the pet adopted.
  -- (NO KEY: a plain FOR UPDATE would deadlock with the foreign key's own lock.)
  select status into v_status from public.pets where id = new.pet_id for no key update;
  if v_status <> 'available' then
    raise exception 'not_available' using errcode = '42501';
  end if;
  update public.pets set status = 'adopted' where id = new.pet_id;
  update public.adoption_requests set status = case when id = new.id then 'accepted' else 'rejected' end
    where pet_id = new.pet_id and status = 'pending';
  return null;
end $$;
revoke execute on function public.adopt_on_request() from public, anon, authenticated;

create trigger adopt_on_request after insert on public.adoption_requests
  for each row execute function public.adopt_on_request();

-- Requests that were already waiting: the oldest one for each available pet wins.
with winners as (
  select distinct on (r.pet_id) r.id, r.pet_id
  from public.adoption_requests r join public.pets p on p.id = r.pet_id
  where r.status = 'pending' and p.status = 'available'
  order by r.pet_id, r.created_at
), decided as (
  update public.adoption_requests r set status = case when r.id = w.id then 'accepted' else 'rejected' end
  from winners w where r.pet_id = w.pet_id and r.status = 'pending'
)
update public.pets p set status = 'adopted' from winners w where p.id = w.pet_id;
