# Production setup

What the production project needs beyond the code. Every step here changes a real project or account, so each one needs Juan's OK. Local development needs none of it (see `CLAUDE.md`).

## Supabase project

1. Create the production project (and a staging one), then `supabase link` and `supabase db push`.
2. Add the first admin by SQL: `insert into private.admins (user_id) select id from auth.users where email = '…'`. They set up an authenticator app on their first visit to `#/admin`.

## Auth settings

Set in the dashboard or with `supabase config push` (which also pushes the email templates):

- **Site URL**: the production domain. Redirect URLs: the domain, plus `/**`.
- **MFA**: TOTP enroll and verify on.
- **Anonymous sign-ins** on, with a CAPTCHA (Turnstile). *The app does not send a CAPTCHA token yet.*
- **Email**: confirmations on, double confirmation of email changes on, minimum password length 8.
- **Email templates**: confirmation, magic link, recovery and email change from `supabase/templates/`, with the subjects in `config.toml`. Their links use `{{ .SiteURL }}`, so the Site URL must be right.
- **SMTP**: the auth emails go through our own sender (below), not Supabase's, which only sends a few an hour.
- Google and GitHub sign-in: production redirect URLs in each provider's console.

## Email sender

1. A Resend account (or similar), with the sending domain verified (DNS records).
2. Auth SMTP settings: Resend's SMTP host, user and key.
3. Edge Function `send-emails`: `supabase functions deploy send-emails` (`config.toml` turns off JWT checks for it: the shared secret protects it), with these secrets (`supabase secrets set`):
   - `NOTIFY_SECRET`: a random value of 32 or more characters;
   - `SITE_URL`: the production domain;
   - `RESEND_API_KEY` and `EMAIL_FROM` (for example `Plato Lleno <avisos@domain>`).
4. Vault secrets, by SQL, so the cron job can wake the function:
   - `select vault.create_secret('https://<ref>.supabase.co/functions/v1/send-emails', 'send_emails_url');`
   - `select vault.create_secret('<the same NOTIFY_SECRET>', 'send_emails_secret');`
5. Check: apply for a pet as a visitor; the shelter's email gets the notice within a minute. `private.outbox` shows `sent_at`, or `last_error` when sending failed.

## Legal (Ley 25.326)

- Set `VITE_CONTACT_EMAIL` in the site's build environment: the privacy policy and terms show it. Until then they show "[correo de contacto, a completar]".
- Have a lawyer review `#/privacidad` and `#/terminos` (`src/features/legal/LegalPages.tsx`). When they change, update `LEGAL_UPDATED` in `src/features/legal/legal.ts`.
- Check whether the database has to be registered with the AAIP.
- Google Fonts receives visitors' IP addresses (the policy says so). Hosting the font with the site would remove that.
- A shelter can't delete its own account: an admin closes the shelter first (suspend it, then delete its pets and account by SQL).

## CI

`.github/workflows/ci.yml` runs on GitHub once the code is pushed: unit tests, lint and build, and the database tests against a fresh local database. It needs no secrets.
