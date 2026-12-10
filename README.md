# Plato Lleno 🐾

Animal shelters in Rosario, Argentina list their pets. Anyone can apply to adopt one, or donate and watch a real feeder drop food, live.

**[Try it live](https://plato-lleno-vert.vercel.app)** · **[Vote for us 🗳️](https://supabase.com/builderday/city/rosario/p/plato-lleno)**

Plato Lleno is competing in Supabase Builder Day Rosario, and anyone can vote.

Built in a 90-minute Supabase hackathon.

## How it works

1. A shelter signs up and adds a pet with a photo. It appears in the gallery instantly.
2. An adopter applies, and the shelter accepts or rejects from its dashboard.
3. Someone donates (simulated payment). The database checks the pet's daily portion limit and queues a feeding.
4. An ESP32 picks it up, turns a servo, and reports back. The pet's page shows each step live.

| Supabase feature | Used for |
|---|---|
| Postgres functions | Donations with a daily cap, adoption decisions, the feeder's work queue |
| Row Level Security | Each shelter edits only its own data; applications stay private |
| Auth | One login can hold a shelter profile and an adopter profile |
| Realtime | Gallery, feedings and adoption inbox |
| Storage | Pet photos, one folder per shelter |

## Run it

Needs Node 26 and a Supabase project with **Confirm email** turned off.

```sh
cp .env.example .env.local      # fill it in
npm install
supabase link --project-ref <your-ref> && supabase db push --remote
npm run seed                    # sample shelters and pets
npm run dev
```

Then `npm run check:access` tests the security rules, and `npm run feeder:sim` stands in for the hardware.

For either feeder, register its token once in the SQL editor:

```sql
insert into devices (name, token_hash) values ('Demo feeder', encode(sha256('<FEEDER_TOKEN>'), 'hex'));
```

Hardware and wiring: [firmware/README.md](firmware/README.md). Photo credits: [public/pets/CREDITS.md](public/pets/CREDITS.md).

The sample shelters, people and phone numbers are invented.
