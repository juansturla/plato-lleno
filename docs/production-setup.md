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

## Payments (Mercado Pago)

Donations go straight to each shelter's Mercado Pago account (marketplace checkout). The platform fee is the shelter's choice, 0 to 10%, and Mercado Pago takes it out of each payment; the dashboard suggests one from what the shelter received in the last 30 days (`fee_tiers`).

1. Create the platform's application at Mercado Pago Developers, as a marketplace: note the client id and client secret.
   - Redirect URI: `https://<ref>.supabase.co/functions/v1/mp-connect`.
   - Webhook (Notificaciones, topic "Pagos"): `https://<ref>.supabase.co/functions/v1/mp-webhook`; note its signing secret.
2. Deploy the functions: `supabase functions deploy mp-connect create-donation mp-webhook mp-refresh` (`config.toml` turns off JWT checks for them: the shared secret and the webhook signature protect them).
3. Their secrets (`supabase secrets set`):
   - `PAYMENTS_SECRET`: a random value of 32 or more characters;
   - `MP_CLIENT_ID`, `MP_CLIENT_SECRET`, `MP_WEBHOOK_SECRET`;
   - `FUNCTIONS_URL`: `https://<ref>.supabase.co/functions/v1`;
   - `SITE_URL` (already set for email). Leave `MP_API_URL` and `MP_AUTH_URL` unset: they default to the real Mercado Pago.
4. Vault secrets, by SQL, so the daily cron job can refresh shelters' tokens:
   - `select vault.create_secret('<the same PAYMENTS_SECRET>', 'payments_secret');`
   - `select vault.create_secret('https://<ref>.supabase.co/functions/v1/mp-refresh', 'mp_refresh_url');`
5. Build the site with `VITE_DONATIONS_OPEN=true`. Until then pets show no donate box.
6. Check with Mercado Pago's test users first: connect a test shelter, donate with a test card, see the donation approved in the dashboard, then refund it from Mercado Pago and see it marked refunded.
7. If a shelter removes the site's access in Mercado Pago, or its tokens can't be renewed, the site stops offering donations for it and emails it to reconnect (`shelter_payments.broken_at`). A shelter that disconnects from the dashboard should also remove the site's access in its Mercado Pago account; Mercado Pago may still notify payments made before, which are then ignored.
8. Ask an accountant how the platform fee is invoiced and taxed (and whether shelters need anything to receive donations) before turning it on.

## Live streams (Twitch)

Shelters connect their Twitch channel by signing in with Twitch (no permissions asked); Twitch then tells the site when the channel goes live or offline (EventSub webhooks).

1. Register the platform's application in the Twitch developer console: note the client id and client secret.
   - OAuth redirect URL: `https://<ref>.supabase.co/functions/v1/twitch-connect`.
2. Deploy the functions: `supabase functions deploy twitch-connect twitch-webhook` (`config.toml` turns off JWT checks for them: the shared secret and Twitch's signature protect them).
3. Their secrets (`supabase secrets set`):
   - `TWITCH_SECRET`: a random value of 32 or more characters;
   - `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`;
   - `TWITCH_EVENTSUB_SECRET`: a random value of 10 to 100 characters, which Twitch uses to sign its webhooks.
   Leave `TWITCH_API_URL`, `TWITCH_AUTH_URL` and `TWITCH_ID_URL` unset: they default to the real Twitch.
4. Vault secret, by SQL: `select vault.create_secret('<the same TWITCH_SECRET>', 'twitch_secret');`
5. Build the site with `VITE_STREAMS_OPEN=true`. Until then shelters see no Twitch card.
6. Check on the real domain (Twitch's player needs HTTPS and names the domain as `parent`): connect a test channel, go live, and see the shelter page update. Phones narrower than Twitch's 400 px minimum player get a link to Twitch instead.
7. Disconnecting doesn't delete the channel's EventSub subscriptions; their notices are ignored. Delete them from the Twitch API if they pile up.

## Legal (Ley 25.326)

- Set `VITE_CONTACT_EMAIL` in the site's build environment: the privacy policy and terms show it. Until then they show "[correo de contacto, a completar]".
- Have a lawyer review `#/privacidad` and `#/terminos` (`src/features/legal/LegalPages.tsx`). When they change, update `LEGAL_UPDATED` in `src/features/legal/legal.ts`.
- Check whether the database has to be registered with the AAIP.
- A shelter can't delete its own account: an admin closes the shelter first (suspend it, then delete its pets and account by SQL).

## CI

`.github/workflows/ci.yml` runs on GitHub once the code is pushed: unit tests, lint and build, and the database tests against a fresh local database. It needs no secrets.

## Hosting and operations

- **Domain and hosting:** a static host for `dist/` (Netlify, Cloudflare Pages, Vercel or similar) on the production domain, with HTTPS. Set the site URL in Auth and `SITE_URL` in the functions to it.
- **Security headers:** `VITE_SUPABASE_URL=https://<ref>.supabase.co npm run headers > dist/_headers` after the build writes them in the `_headers` format Netlify and Cloudflare Pages read (another host: copy the same headers into its config). They allow only the site and the Supabase project; `vite preview` serves the same ones locally, to check the built site under them. If HSTS is new for the domain, start with a short `max-age` and raise it once all is well.
- **Backups:** a paid Supabase plan for daily backups, and point-in-time restore if the budget allows. Rehearse one restore into a spare project before launch.
- **Error tracking:** a front-end service (Sentry or similar) for the site; add its host to `connect-src` in `src/lib/headers.ts`. Watch Edge Function logs and `private.outbox.last_error` in the Supabase dashboard, and set alerts there.
- **Uptime:** a check on the home page and on `https://<ref>.supabase.co/rest/v1/` every few minutes.
