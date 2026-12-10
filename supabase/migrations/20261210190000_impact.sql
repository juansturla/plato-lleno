-- Totals for the public impact page. Only sums per shelter: never donor names or single donations.
create function public.impact_stats() returns table (
  shelter_id uuid, name text, barrio text, donated bigint, donations bigint, meals bigint, pending_requests bigint)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, s.barrio,
    coalesce((select sum(d.amount) from public.donations d where d.shelter_id = s.id), 0),
    (select count(*) from public.donations d where d.shelter_id = s.id),
    (select count(*) from public.feedings f join public.pets p on p.id = f.pet_id where p.shelter_id = s.id and f.status = 'done'),
    (select count(*) from public.adoption_requests r join public.pets p on p.id = r.pet_id where p.shelter_id = s.id and r.status = 'pending')
  from public.shelters s
$$;
revoke execute on function public.impact_stats() from public;
grant execute on function public.impact_stats() to anon, authenticated;
