-- Ley 25.326: people can download their data and delete their account; phone numbers don't stay forever.

/** Everything the site keeps about the signed-in user, as one JSON document. */
create function public.export_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_shelter uuid;
begin
  if v_user is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  select id into v_shelter from public.shelters where owner_id = v_user;
  return jsonb_build_object(
    'exported_at', now(),
    'account', (select jsonb_build_object('email', u.email, 'created_at', u.created_at, 'anonymous', u.is_anonymous)
      from auth.users u where u.id = v_user),
    'profiles', coalesce((select jsonb_agg(jsonb_build_object('role', p.role, 'name', p.name, 'created_at', p.created_at))
      from public.profiles p where p.id = v_user), '[]'),
    'applications', coalesce((select jsonb_agg(jsonb_build_object('pet', pet.name, 'name', r.applicant_name, 'phone', r.phone,
        'housing', r.housing, 'message', r.message, 'status', r.status, 'created_at', r.created_at) order by r.created_at)
      from public.adoption_requests r join public.pets pet on pet.id = r.pet_id where r.applicant_id = v_user), '[]'),
    'shelter', (select to_jsonb(s) - 'owner_id' || jsonb_build_object('details', (select to_jsonb(d) - 'shelter_id' - 'reviewed_by'
        from public.shelter_details d where d.shelter_id = s.id))
      from public.shelters s where s.id = v_shelter),
    'pets', coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at) from public.pets p where p.shelter_id = v_shelter), '[]'));
end $$;

/**
 * Deletes the signed-in account. Their applications stay for the shelters' records, without name, phone or message;
 * pending ones are withdrawn. An account with a shelter can't delete itself: an admin closes the shelter first.
 */
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  if exists (select 1 from public.shelters where owner_id = v_user) then raise exception 'has_shelter'; end if;
  update public.adoption_requests set status = 'withdrawn' where applicant_id = v_user and status = 'pending';
  update public.adoption_requests set applicant_name = 'Cuenta borrada', phone = '-', housing = '', message = ''
    where applicant_id = v_user;
  delete from auth.users where id = v_user; -- profiles go with it; applications keep no link to it
end $$;

revoke execute on function public.export_my_data(), public.delete_my_account() from public, anon;
grant execute on function public.export_my_data(), public.delete_my_account() to authenticated;

-- A phone number is needed while the shelter decides. A year after a closed application, it goes.
create function private.forget_old_phones() returns void
language sql security definer set search_path = '' as $$
  update public.adoption_requests set phone = '-'
  where status <> 'pending' and phone <> '-' and created_at < now() - interval '12 months'
$$;
revoke execute on function private.forget_old_phones() from public, anon, authenticated;
select cron.schedule('forget-old-phones', '41 4 * * *', 'select private.forget_old_phones()');
