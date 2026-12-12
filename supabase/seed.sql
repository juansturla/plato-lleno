-- Local development only: `supabase db reset` runs this after the migrations. Never pushed to a real project.
-- An admin account for #/admin: admin@example.com / local-admin-password (set up the authenticator app on first sign-in).
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change)
values ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000ad', 'authenticated', 'authenticated',
  'admin@example.com', extensions.crypt('local-admin-password', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('00000000-0000-0000-0000-0000000000ad', '00000000-0000-0000-0000-0000000000ad',
  '{"sub":"00000000-0000-0000-0000-0000000000ad","email":"admin@example.com"}', 'email', now(), now(), now());
insert into private.admins (user_id) values ('00000000-0000-0000-0000-0000000000ad');

-- Email notices: the cron job wakes the local Edge Function, which shares this secret (supabase/functions/.env).
select vault.create_secret('http://supabase_kong_supabase-hackaton:8000/functions/v1/send-emails', 'send_emails_url');
select vault.create_secret('local-send-emails-secret-0123456789abcdef', 'send_emails_secret');

-- Payments: the functions share this secret (supabase/functions/.env); the cron job wakes mp-refresh.
select vault.create_secret('local-payments-secret-0123456789abcdef', 'payments_secret');
select vault.create_secret('http://supabase_kong_supabase-hackaton:8000/functions/v1/mp-refresh', 'mp_refresh_url');
-- Live streams: the Twitch functions share this secret (supabase/functions/.env).
select vault.create_secret('local-twitch-secret-0123456789abcdef0123', 'twitch_secret');
