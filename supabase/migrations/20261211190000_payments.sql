-- Donations through Mercado Pago. Each shelter connects its own account; a donation is paid straight to it, and
-- Mercado Pago deducts the shelter's optional maintenance fee (marketplace_fee) for the site.
-- The Edge Functions (mp-connect, create-donation, mp-webhook, mp-refresh) reach the database through the functions
-- below, with a secret shared through Vault (payments_secret), like send-emails. Tokens live in Vault.

-- ---------- Donations ----------

alter table public.donations
  alter column pet_id drop not null,
  add column status text not null default 'pending' check (status in ('pending', 'approved', 'failed', 'refunded', 'charged_back')),
  add column purpose text not null default 'food' check (purpose in ('food', 'treatment')),
  add column mp_payment_id text unique,
  add column fee_amount int not null default 0 check (fee_amount >= 0);
-- Donations from before payments were recorded as made.
update public.donations set status = 'approved';
create index on public.donations (pet_id);

-- Totals count approved donations only.
create or replace function public.impact_stats() returns table (
  shelter_id uuid, name text, barrio text, donated bigint, donations bigint, meals bigint, pending_requests bigint)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, s.barrio,
    coalesce((select sum(d.amount) from public.donations d where d.shelter_id = s.id and d.status = 'approved'), 0),
    (select count(*) from public.donations d where d.shelter_id = s.id and d.status = 'approved'),
    (select count(*) from public.feedings f join public.pets p on p.id = f.pet_id where p.shelter_id = s.id and f.status = 'done'),
    (select count(*) from public.adoption_requests r join public.pets p on p.id = r.pet_id where p.shelter_id = s.id and r.status = 'pending')
  from public.shelters s
  where s.status = 'approved'
$$;

-- The admin summary: approved donations, and the fees the site received each month.
do $$
declare
  v_def text := pg_get_functiondef('public.admin_stats()'::regprocedure);
begin
  v_def := replace(v_def, $r$'donated', (select coalesce(sum(d.amount), 0) from public.donations d where d.created_at$r$,
    $r$'fees', (select coalesce(sum(d.fee_amount), 0) from public.donations d where d.status = 'approved' and d.created_at >= m and d.created_at < m + interval '1 month'),
        'donated', (select coalesce(sum(d.amount), 0) from public.donations d where d.status = 'approved' and d.created_at$r$);
  if v_def not like '%''fees''%' then raise exception 'admin_stats changed: update this migration'; end if;
  execute v_def;
end $$;

-- ---------- Fees ----------

/** The suggested fee by money received in the last 30 days. Change the rows, not the code. */
create table public.fee_tiers (
  min_monthly int primary key check (min_monthly >= 0),
  percent numeric(4, 2) not null check (percent between 0 and 10)
);
insert into public.fee_tiers values (0, 0), (100000, 2), (1000000, 3);
alter table public.fee_tiers enable row level security;
create policy "anyone reads the fee tiers" on public.fee_tiers for select to anon, authenticated using (true);
revoke all on public.fee_tiers from anon, authenticated; -- new tables come with every right: keep only reading
grant select on public.fee_tiers to anon, authenticated;

-- ---------- Connected accounts ----------

/** A shelter's Mercado Pago account. The tokens are in Vault: mp_access:<shelter>, mp_refresh:<shelter>. */
create table public.shelter_payments (
  shelter_id uuid primary key references public.shelters (id) on delete restrict,
  mp_user_id text not null unique,
  fee_percent numeric(4, 2) not null default 0 check (fee_percent between 0 and 10),
  connected_at timestamptz not null default now(),
  token_expires_at timestamptz not null
);
alter table public.shelter_payments enable row level security;
create policy "shelters see their account" on public.shelter_payments for select to authenticated using (private.owns_shelter(shelter_id));
create policy "admins see every account" on public.shelter_payments for select to authenticated using (private.is_admin());
revoke all on public.shelter_payments from anon, authenticated;
grant select (shelter_id, fee_percent, connected_at) on public.shelter_payments to authenticated;

-- Shelters that can take donations: public, so the pet page knows whether to offer them.
alter table public.shelters add column accepts_donations boolean not null default false;
grant select (accepts_donations) on public.shelters to anon, authenticated;
alter publication supabase_realtime set table public.shelters (id, name, barrio, description, phone, created_at, status, review_note,
  has_feeder, accepts_donations), public.pets, public.adoption_requests, public.donations, public.feedings, public.reports;

create table private.mp_states (
  state_hash text primary key,
  shelter_id uuid not null references public.shelters (id) on delete cascade,
  created_at timestamptz not null default now()
);

create function private.money_received_30d(p_shelter uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(amount), 0) from public.donations
  where shelter_id = p_shelter and status = 'approved' and created_at > now() - interval '30 days'
$$;

create function private.suggested_fee(p_shelter uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select percent from public.fee_tiers where min_monthly <= private.money_received_30d(p_shelter) order by min_monthly desc limit 1
$$;

/** The dashboard's donations panel: connection, fee, suggestion, and what went to the site each month. */
create function public.my_payments() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_shelter uuid := public.my_shelter_id();
  v_account public.shelter_payments;
begin
  if v_shelter is null then raise exception 'not_allowed' using errcode = '42501'; end if;
  select * into v_account from public.shelter_payments where shelter_id = v_shelter;
  return jsonb_build_object(
    'connected', v_account.shelter_id is not null,
    'fee_percent', v_account.fee_percent,
    'suggested_percent', private.suggested_fee(v_shelter),
    'received_30d', private.money_received_30d(v_shelter),
    'months', coalesce((select jsonb_agg(jsonb_build_object('month', m,
        'received', (select coalesce(sum(d.amount), 0) from public.donations d
          where d.shelter_id = v_shelter and d.status = 'approved' and d.created_at >= m and d.created_at < m + interval '1 month'),
        'fees', (select coalesce(sum(d.fee_amount), 0) from public.donations d
          where d.shelter_id = v_shelter and d.status = 'approved' and d.created_at >= m and d.created_at < m + interval '1 month'))
        order by m desc)
      from generate_series(date_trunc('month', now()) - interval '5 months', date_trunc('month', now()), interval '1 month') m), '[]'));
end $$;

/** The shelter chooses its fee: any rate from 0 to 10%. Nothing changes it without the shelter. */
create function public.set_my_fee(p_percent numeric) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_percent is null or p_percent < 0 or p_percent > 10 then raise exception 'bad_fee'; end if;
  update public.shelter_payments set fee_percent = round(p_percent, 2) where shelter_id = public.my_shelter_id();
  if not found then raise exception 'not_allowed' using errcode = '42501'; end if;
end $$;

/** Starts connecting Mercado Pago: a one-time state for the OAuth round trip, valid 15 minutes. */
create function public.start_mp_connect() returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_shelter uuid := public.my_shelter_id();
  v_state text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if v_shelter is null or not private.shelter_is_approved(v_shelter) or private.is_suspended() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  delete from private.mp_states where created_at < now() - interval '15 minutes';
  insert into private.mp_states (state_hash, shelter_id) values (encode(extensions.digest(v_state, 'sha256'), 'hex'), v_shelter);
  return v_state;
end $$;

-- ---------- For the Edge Functions ----------

create function private.payments_secret_ok(p_secret text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(length(p_secret) >= 32 and p_secret = (
    select decrypted_secret from vault.decrypted_secrets where name = 'payments_secret'), false)
$$;

create function private.require_payments_secret(p_secret text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.payments_secret_ok(p_secret) then raise exception 'not_allowed' using errcode = '42501'; end if;
end $$;

create function private.put_secret(p_name text, p_value text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := (select id from vault.secrets where name = p_name);
begin
  if v_id is null then perform vault.create_secret(p_value, p_name);
  else perform vault.update_secret(v_id, p_value); end if;
end $$;

/** OAuth callback: checks the state and stores the shelter's account and tokens. Returns the shelter. */
create function public.pay_finish_connect(p_secret text, p_state text, p_mp_user_id text, p_access text, p_refresh text, p_expires_in int)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_shelter uuid;
begin
  perform private.require_payments_secret(p_secret);
  delete from private.mp_states where state_hash = encode(extensions.digest(coalesce(p_state, ''), 'sha256'), 'hex')
    and created_at > now() - interval '15 minutes'
    returning shelter_id into v_shelter;
  if v_shelter is null then raise exception 'invalid_state'; end if;
  if exists (select 1 from public.shelter_payments where mp_user_id = p_mp_user_id and shelter_id <> v_shelter) then
    raise exception 'account_in_use';
  end if;
  perform private.put_secret('mp_access:' || v_shelter, p_access);
  perform private.put_secret('mp_refresh:' || v_shelter, p_refresh);
  insert into public.shelter_payments (shelter_id, mp_user_id, fee_percent, token_expires_at)
    values (v_shelter, p_mp_user_id, private.suggested_fee(v_shelter), now() + make_interval(secs => p_expires_in))
    on conflict (shelter_id) do update set mp_user_id = excluded.mp_user_id, token_expires_at = excluded.token_expires_at;
  update public.shelters set accepts_donations = true where id = v_shelter;
  return v_shelter;
end $$;

/** A new donation, pending until Mercado Pago confirms it. Returns what the checkout needs, including the shelter's token. */
create function public.pay_new_donation(p_secret text, p_shelter_id uuid, p_pet_id uuid, p_amount int, p_purpose text, p_donor_name text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_account public.shelter_payments;
  v_shelter public.shelters;
  v_pet public.pets;
  v_id uuid;
  v_fee int;
begin
  perform private.require_payments_secret(p_secret);
  select * into v_shelter from public.shelters where id = p_shelter_id and status = 'approved';
  select * into v_account from public.shelter_payments where shelter_id = p_shelter_id;
  if v_shelter.id is null or v_account.shelter_id is null then raise exception 'not_accepting'; end if;
  if p_pet_id is not null then
    select * into v_pet from public.pets where id = p_pet_id and shelter_id = p_shelter_id and archived_at is null and hidden_at is null;
    if v_pet.id is null then raise exception 'not_accepting'; end if;
  end if;
  if p_amount is null or p_amount < 100 or p_amount > 1000000 then raise exception 'bad_amount'; end if;
  if p_purpose not in ('food', 'treatment') then raise exception 'bad_purpose'; end if;
  v_fee := floor(p_amount * v_account.fee_percent / 100);
  insert into public.donations (pet_id, shelter_id, donor_name, amount, outcome, status, purpose, fee_amount)
    values (p_pet_id, p_shelter_id, left(coalesce(nullif(trim(p_donor_name), ''), 'Anónimo'), 40), p_amount, 'fund', 'pending', p_purpose, v_fee)
    returning id into v_id;
  return jsonb_build_object('donation_id', v_id, 'fee_amount', v_fee, 'shelter', v_shelter.name, 'pet', v_pet.name,
    'access_token', (select decrypted_secret from vault.decrypted_secrets where name = 'mp_access:' || p_shelter_id));
end $$;

/** For the webhook: the token of the shelter whose Mercado Pago account received a payment. */
create function public.pay_token_for(p_secret text, p_mp_user_id text) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_payments_secret(p_secret);
  return (select s.decrypted_secret from public.shelter_payments a
    join vault.decrypted_secrets s on s.name = 'mp_access:' || a.shelter_id where a.mp_user_id = p_mp_user_id);
end $$;

/** For the webhook: what Mercado Pago says about the payment of a donation. Ignores a payment that doesn't match it. */
create function public.pay_update(p_secret text, p_donation_id uuid, p_mp_payment_id text, p_mp_user_id text, p_status text, p_amount numeric)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_status text := case p_status
    when 'approved' then 'approved' when 'refunded' then 'refunded' when 'charged_back' then 'charged_back'
    when 'rejected' then 'failed' when 'cancelled' then 'failed' else 'pending' end;
begin
  perform private.require_payments_secret(p_secret);
  update public.donations d set status = v_status, mp_payment_id = p_mp_payment_id
  where d.id = p_donation_id and d.amount = p_amount
    and (d.mp_payment_id is null or d.mp_payment_id = p_mp_payment_id)
    and exists (select 1 from public.shelter_payments a where a.shelter_id = d.shelter_id and a.mp_user_id = p_mp_user_id);
end $$;

/** For mp-refresh: tokens that expire within 30 days. */
create function public.pay_due_refresh(p_secret text) returns table (shelter_id uuid, refresh_token text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_payments_secret(p_secret);
  return query select a.shelter_id, s.decrypted_secret::text from public.shelter_payments a
    join vault.decrypted_secrets s on s.name = 'mp_refresh:' || a.shelter_id
    where a.token_expires_at < now() + interval '30 days';
end $$;

create function public.pay_store_tokens(p_secret text, p_shelter_id uuid, p_access text, p_refresh text, p_expires_in int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_payments_secret(p_secret);
  perform private.put_secret('mp_access:' || p_shelter_id, p_access);
  perform private.put_secret('mp_refresh:' || p_shelter_id, p_refresh);
  update public.shelter_payments set token_expires_at = now() + make_interval(secs => p_expires_in) where shelter_id = p_shelter_id;
end $$;

-- ---------- Who can call what ----------

revoke execute on function public.my_payments(), public.set_my_fee(numeric), public.start_mp_connect(),
  public.pay_finish_connect(text, text, text, text, text, int), public.pay_new_donation(text, uuid, uuid, int, text, text),
  public.pay_token_for(text, text), public.pay_update(text, uuid, text, text, text, numeric), public.pay_due_refresh(text),
  public.pay_store_tokens(text, uuid, text, text, int) from public;
grant execute on function public.my_payments(), public.set_my_fee(numeric), public.start_mp_connect() to authenticated;
grant execute on function public.pay_finish_connect(text, text, text, text, text, int), public.pay_new_donation(text, uuid, uuid, int, text, text),
  public.pay_token_for(text, text), public.pay_update(text, uuid, text, text, text, numeric), public.pay_due_refresh(text),
  public.pay_store_tokens(text, uuid, text, text, int) to anon, authenticated;
revoke execute on function private.money_received_30d(uuid), private.suggested_fee(uuid), private.payments_secret_ok(text),
  private.require_payments_secret(text), private.put_secret(text, text) from public, anon, authenticated;

/** Wakes mp-refresh once a day. Needs the Vault secrets mp_refresh_url and payments_secret. */
create function private.kick_mp_refresh() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'mp_refresh_url');
  v_secret text := (select decrypted_secret from vault.decrypted_secrets where name = 'payments_secret');
begin
  if v_url is null or v_secret is null then return; end if;
  if not exists (select 1 from public.shelter_payments where token_expires_at < now() + interval '30 days') then return; end if;
  perform net.http_post(url := v_url, body := '{}'::jsonb,
    headers := jsonb_build_object('content-type', 'application/json', 'x-payments-secret', v_secret));
end $$;
revoke execute on function private.kick_mp_refresh() from public, anon, authenticated;
select cron.schedule('refresh-mp-tokens', '13 5 * * *', 'select private.kick_mp_refresh()');
