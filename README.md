# Plato Lleno 🐾

Animal shelters in Rosario, Argentina list their pets. People apply to adopt one, or donate to the shelter through Mercado Pago. Shelters can also show their Twitch stream.

It started as a 90-minute project at the Supabase Builder Day Rosario hackathon and kept growing after it. Everything below runs locally against a local Supabase, with fake Mercado Pago and Twitch servers.

Someone donates from their phone. The money goes straight to the shelter's Mercado Pago, and the totals update live:

![A donation on a phone: pick an amount, pay on the simulated Mercado Pago checkout, get a thank-you, see the totals page with the new amount](docs/media/donate.gif)

Someone applies to adopt without making an account. When the shelter accepts, their screen celebrates:

![An adoption request on a phone: fill in the form, see it pending, then fireworks and "¡Roque tiene casa!" when the shelter accepts](docs/media/adopt.gif)

For visitors: the gallery, a pet's page, and a shelter that's live on Twitch.

![Three phone screens: the gallery, Roque's page with the adoption form, and a shelter's page showing it's live on Twitch and the donation box](docs/media/visitors.jpg)

For shelters and the team: the adoption inbox, donations and the optional fee for the site, and the admin review queue.

![Three phone screens: a pending adoption request, the shelter's Mercado Pago donations, and the admin panel listing shelters to review](docs/media/shelters.jpg)

## How it works

1. A shelter signs up. An admin reviews it before its pets show up.
2. The shelter adds pets with photos. They appear in the gallery live.
3. An adopter applies. The first application opens an anonymous session, which they can later keep by adding an email.
4. The shelter gets an email and accepts or rejects from its inbox. The adopter sees the answer live (and by email, if they saved one), and an acceptance sets off fireworks on every open screen.
5. The shelter connects its Mercado Pago account. Donations go to the shelter, for food or general needs, and the site never holds the money. A shelter can choose a small fee for the site, or none.
6. A shelter that streams on Twitch connects its channel. Its page shows when it's live.

| Supabase feature | Used for |
|---|---|
| Postgres functions | Adoption decisions, shelter review, donations and fees, merging accounts |
| Row Level Security and column grants | Each shelter edits only its own data; applications and shelter owners stay private |
| Auth | Email and password, anonymous sign-ins for adopters, TOTP for admins, Spanish email templates |
| Realtime | Gallery, adoption inbox, celebrations, totals |
| Storage | Pet photos, one folder per shelter |
| Edge Functions | Emails, Mercado Pago (OAuth, checkout, signed webhooks, token refresh), Twitch (sign-in, EventSub) |
| Vault, pg_cron, pg_net | Payment tokens and secrets, the email queue every minute, the daily token refresh |
| pgTAP | Tests of the database rules, run in CI |

## Run it locally

Needs Node 26, Docker and the Supabase CLI.

```sh
npm install
cp .env.example .env.local                                  # set DEMO_PASSWORD
cp supabase/functions/.env.example supabase/functions/.env
supabase start                                              # applies migrations and seed.sql
```

Give Vite and the scripts the local URL and key from `supabase status` (values in the environment win over `.env.local`):

```sh
export VITE_SUPABASE_URL=http://127.0.0.1:54321
export VITE_SUPABASE_PUBLISHABLE_KEY=<publishable key from supabase status>
```

Then, each in its own terminal:

```sh
npm run mp:mock                                             # fake Mercado Pago on 127.0.0.1:54399
npm run twitch:mock                                         # fake Twitch on 127.0.0.1:54398
VITE_DONATIONS_OPEN=true VITE_STREAMS_OPEN=true npm run dev
```

Sample data:

1. `npm run seed` creates three shelters, waiting for review, and an adopter.
2. Open `#/admin`, sign in as `admin@example.com` / `local-admin-password`, set up an authenticator app, and approve the shelters.
3. `npm run seed` again adds their pets.

Shelters sign in as `refugio1@example.com` (and 2, 3) with `DEMO_PASSWORD`. In the dashboard's **Actividad** tab they connect Mercado Pago and Twitch; both fakes accept straight away. `curl -X POST 127.0.0.1:54398/test/live/<user id>` puts a channel live. Emails land in Mailpit at http://127.0.0.1:54324.

Checks, all run in CI:

```sh
npm test && npm run test:db && npm run lint && npm run build
```

## Where it started

At the hackathon each pet had a feeder: a donation queued a portion, and an ESP32 turned a servo to drop it, live on every screen. The feeder is switched off for now. Hardware and wiring: [firmware/README.md](firmware/README.md).

![The hackathon version: a donation on a phone fills the pet's plate live on a second screen](docs/media/hackathon-donate.gif)

## More

- [Design spec](docs/superpowers/specs/2026-12-10-plato-lleno-design.md), and [what came after the hackathon](docs/superpowers/specs/2026-12-11-production-release-design.md)
- [Going to production](docs/production-setup.md): the accounts and settings a real deployment needs
- Photo credits: [public/pets/CREDITS.md](public/pets/CREDITS.md)

The sample shelters, people and phone numbers are invented.
