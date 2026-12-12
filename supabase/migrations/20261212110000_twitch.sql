-- Shelters can show their Twitch stream. A shelter connects its channel by signing in with Twitch (no scopes), which
-- proves the channel is its own; Twitch then tells the Edge Function twitch-webhook when the channel goes live or
-- offline (EventSub). The Edge Functions reach the database through stream_* functions, gated by the Vault secret
-- twitch_secret, like the payment ones.

-- What visitors see: the channel and since when it is live. Only the functions below write them.
alter table public.shelters
  add column twitch_login text check (twitch_login ~ '^[a-z0-9_]{1,25}$'),
  add column live_since timestamptz;
grant select (twitch_login, live_since) on public.shelters to anon, authenticated;
alter publication supabase_realtime set table public.shelters (id, name, barrio, description, phone, created_at, status, review_note,
  has_feeder, accepts_donations, twitch_login, live_since), public.pets, public.adoption_requests, public.donations, public.feedings, public.reports;

create table private.twitch_accounts (
  shelter_id uuid primary key references public.shelters (id) on delete cascade,
  twitch_user_id text not null unique,
  connected_at timestamptz not null default now()
);

create table private.twitch_states (
  state_hash text primary key,
  shelter_id uuid not null references public.shelters (id) on delete cascade,
  created_at timestamptz not null default now()
);

create function private.require_twitch_secret(p_secret text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(length(p_secret) >= 32 and p_secret = (
      select decrypted_secret from vault.decrypted_secrets where name = 'twitch_secret'), false) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
end $$;

/** Starts connecting Twitch: a one-time state for the sign-in round trip, valid 15 minutes. */
create function public.start_twitch_connect() returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_shelter uuid := public.my_shelter_id();
  v_state text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if v_shelter is null or not private.shelter_is_approved(v_shelter) or private.is_suspended() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  delete from private.twitch_states where created_at < now() - interval '15 minutes';
  insert into private.twitch_states (state_hash, shelter_id) values (encode(extensions.digest(v_state, 'sha256'), 'hex'), v_shelter);
  return v_state;
end $$;

/** Sign-in callback: checks the state and links the channel. Returns the shelter. */
create function public.stream_finish_connect(p_secret text, p_state text, p_twitch_user_id text, p_login text, p_live boolean)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_shelter uuid;
begin
  perform private.require_twitch_secret(p_secret);
  delete from private.twitch_states where state_hash = encode(extensions.digest(coalesce(p_state, ''), 'sha256'), 'hex')
    and created_at > now() - interval '15 minutes'
    returning shelter_id into v_shelter;
  if v_shelter is null then raise exception 'invalid_state'; end if;
  if exists (select 1 from private.twitch_accounts where twitch_user_id = p_twitch_user_id and shelter_id <> v_shelter) then
    raise exception 'account_in_use';
  end if;
  insert into private.twitch_accounts (shelter_id, twitch_user_id) values (v_shelter, p_twitch_user_id)
    on conflict (shelter_id) do update set twitch_user_id = excluded.twitch_user_id, connected_at = now();
  update public.shelters set twitch_login = lower(p_login), live_since = case when p_live then now() end where id = v_shelter;
  return v_shelter;
end $$;

/** For twitch-webhook: a channel went live or offline. Unknown channels (disconnected ones) change nothing. */
create function public.stream_set_live(p_secret text, p_twitch_user_id text, p_live boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_twitch_secret(p_secret);
  update public.shelters s set live_since = case when p_live then coalesce(s.live_since, now()) end
  from private.twitch_accounts a where a.twitch_user_id = p_twitch_user_id and s.id = a.shelter_id;
end $$;

/** The shelter takes its channel off its page. */
create function public.disconnect_my_twitch() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_shelter uuid := public.my_shelter_id();
begin
  if v_shelter is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  delete from private.twitch_accounts where shelter_id = v_shelter;
  update public.shelters set twitch_login = null, live_since = null where id = v_shelter;
end $$;

revoke execute on function public.start_twitch_connect(), public.stream_finish_connect(text, text, text, text, boolean),
  public.stream_set_live(text, text, boolean), public.disconnect_my_twitch() from public;
grant execute on function public.start_twitch_connect(), public.disconnect_my_twitch() to authenticated;
grant execute on function public.stream_finish_connect(text, text, text, text, boolean), public.stream_set_live(text, text, boolean)
  to anon, authenticated;
revoke execute on function private.require_twitch_secret(text) from public, anon, authenticated;
