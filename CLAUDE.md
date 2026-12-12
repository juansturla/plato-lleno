# Plato Lleno

A site where Rosario animal shelters list their pets: people apply to adopt one, or donate and make an ESP32 feeder drop food. Built in a 90-minute Supabase hackathon.

**Start here:** read [docs/superpowers/specs/2026-12-10-plato-lleno-design.md](docs/superpowers/specs/2026-12-10-plato-lleno-design.md).

## Repo

- Public repo: https://github.com/juansturla/plato-lleno. Push only when Juan says so.
- Supabase project `supabase-hackaton` (ref `gutnzfkphswokhkrvsoy`). Changing it (`db push`, `db query`, `config push`) needs Juan's OK first.

## Environment

- Node 26: `export PATH="$HOME/.nvm/versions/node/v26.13.1/bin:$PATH"` in a non-interactive shell.
- `.env.local` (git-ignored): Supabase URL, publishable key, `FEEDER_TOKEN`, `DEMO_PASSWORD`. Never print or commit it. Never use a secret key.

## Commands

```sh
npm run dev      # Vite dev server
npm test         # vitest run
npm run lint     # oxlint
npm run build    # tsc -b && vite build
npm run test:db        # database rules (pgTAP), against the local Supabase: needs `supabase start`
npm run seed           # sample data
npm run feeder:sim     # simulated feeder (the feeder is switched off for now)
npm run mp:mock        # fake Mercado Pago on 127.0.0.1:54399, for local donations
npm run headers        # security headers (CSP) for the host, as a _headers file
npm run twitch:mock    # fake Twitch on 127.0.0.1:54398, for local live streams
```

Before calling work done: `npm test && npm run test:db && npm run lint && npm run build` must all pass.

Admins are rows in `private.admins`, added only by SQL (`insert into private.admins (user_id) select id from auth.users where email = '…'`). They confirm each session with an authenticator app. New shelters wait for an admin's approval; the seed adds their pets on a second run.

Adopters have no account screen: the first application opens an anonymous session (`apply_for_pet`), and "Mis solicitudes" lets them save it with an email, or move it into an existing account (`start_merge` / `finish_merge`). Locally email changes need no confirmation (`enable_confirmations = false`); production must keep confirmations on. The CAPTCHA for anonymous sign-ins is not wired yet.

Shelters' `owner_id` is private (column grants): find your own shelter with `rpc('my_shelter_id')` and select shelter columns by name, never `*`. Production steps that need Juan are in [docs/production-setup.md](docs/production-setup.md).

Email: triggers put notices (new application, decision, shelter review) in `private.outbox`; a cron job wakes the Edge Function `send-emails` every minute, which sends through Resend (`RESEND_API_KEY`, `EMAIL_FROM`) or, locally, Mailpit (http://127.0.0.1:54324). Locally: `cp supabase/functions/.env.example supabase/functions/.env` before `supabase start`; `seed.sql` adds the matching Vault secrets. Auth emails use the Spanish templates in `supabase/templates/`, whose links carry `?token_hash=` (verified in `src/lib/supabase.ts`), so they work in any browser. A template or config change needs `supabase stop && supabase start`.

Payments: shelters connect their Mercado Pago account (`mp-connect`, OAuth; tokens in Vault) and choose an optional fee for the site (`set_my_fee`, suggested from `fee_tiers`). Donations go to the shelter, never to one pet, for `food` or `general` needs. `create-donation` makes a checkout preference; `mp-webhook` checks the signature and updates `donations.status`; `mp-refresh` renews tokens daily. A connection Mercado Pago stops accepting is marked broken (`pay_mark_broken`: donations stop, the shelter gets an email and a reconnect button); shelters can also disconnect (`disconnect_my_mp`). The fake's `POST /test/revoke/<user id>` simulates a revoked access. The Edge Functions reach the database only through `pay_*` functions gated by the `payments_secret` Vault secret. Locally run `npm run mp:mock` and start Vite with `VITE_DONATIONS_OPEN=true`. Only approved donations count in totals.

Live streams: shelters connect Twitch by signing in (`twitch-connect`, no scopes) and `twitch-webhook` sets `shelters.live_since` from EventSub, through `stream_*` functions gated by the `twitch_secret` Vault secret. The shelter page shows the player only after a tap and only when there's room for Twitch's 400 px minimum; phones get a link. Locally run `npm run twitch:mock` and start Vite with `VITE_STREAMS_OPEN=true`; the fake's `POST /test/live/<id>` and `/test/offline/<id>` switch a channel.

The gallery pages through pets in the database (`list_rank`, `PAGE_SIZE`) and listens live only to the rows on screen (`liveFilter`). The font is served from `public/fonts/`: the site loads nothing from other hosts, and the CSP in `src/lib/headers.ts` keeps it that way.

To try the app locally without touching the real project, give Vite and the scripts the local URL and key from `supabase status` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`): values in the environment win over `.env.local`.

## Architecture

```
supabase/migrations/   tables, rules (RLS + grants), actions (save_my_shelter, decide_adoption, review_shelter, …); the feeder's are switched off
src/lib/               supabase client, row types, session (useSession), useLive (load + Realtime), hash route
src/features/public/   gallery, pet page, donate box, live feedings
src/features/adopter/  both sign-ins, adoption form, my applications
src/features/shelter/  shelter dashboard: profile, pets, adoption inbox, activity
src/features/impact/   public totals page
src/features/legal/    privacy policy and terms (#/privacidad, #/terminos), consent, download my data, delete my account
src/features/admin/    admin panel (#/admin): shelter review queue, reports, accounts, audit log, summary; MFA required
firmware/feeder/       ESP32 sketch (servo + LCD); secrets.h is git-ignored
scripts/               sample data, simulated feeder
supabase/functions/    send-emails (email notices); _shared/emails.ts renders them (tested with vitest)
supabase/templates/    auth emails, in Spanish
supabase/tests/database/  pgTAP tests of the database rules; _helpers.psql acts as users
supabase/seed.sql      local only (db reset): admin@example.com / local-admin-password
```

## Conventions

- Code, comments, commits and docs in English. Interface text in Spanish from Rosario ("vos").
- Phone first: check at 360 and 390 px wide.
- **TDD is the rule** for pure logic: it lives in `.ts` files with colocated `*.test.ts`, out of components. No component tests.
- Pin dependencies to existing majors; don't add one when a few lines will do.
- Tailwind v4, CSS-first: tokens and `.card`, `.btn`, `.btn-feed`, `.btn-ghost`, `.field`, `.label`, `.chip` are in `src/index.css`.
- Never add co-author or AI attribution to commits or PRs.
- Commit to `main`; push only when asked.
