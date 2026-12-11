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
```

Before calling work done: `npm test && npm run test:db && npm run lint && npm run build` must all pass.

To try the app locally without touching the real project, give Vite and the scripts the local URL and key from `supabase status` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`): values in the environment win over `.env.local`.

## Architecture

```
supabase/migrations/   tables, rules (RLS + grants), actions (donate, decide_adoption, claim_feeding, complete_feeding)
src/lib/               supabase client, row types, session (useSession), useLive (load + Realtime), hash route
src/features/public/   gallery, pet page, donate box, live feedings
src/features/adopter/  both sign-ins, adoption form, my applications
src/features/shelter/  shelter dashboard: profile, pets, adoption inbox, activity
src/features/impact/   public totals page for the projector
firmware/feeder/       ESP32 sketch (servo + LCD); secrets.h is git-ignored
scripts/               sample data, simulated feeder
supabase/tests/database/  pgTAP tests of the database rules; _helpers.psql acts as users
```

## Conventions

- Code, comments, commits and docs in English. Interface text in Spanish from Rosario ("vos").
- Phone first: check at 360 and 390 px wide.
- **TDD is the rule** for pure logic: it lives in `.ts` files with colocated `*.test.ts`, out of components. No component tests.
- Pin dependencies to existing majors; don't add one when a few lines will do.
- Tailwind v4, CSS-first: tokens and `.card`, `.btn`, `.btn-feed`, `.btn-ghost`, `.field`, `.label`, `.chip` are in `src/index.css`.
- Never add co-author or AI attribution to commits or PRs.
- Commit to `main`; push only when asked.
