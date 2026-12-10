# Plato Lleno: first version

**Intent.** Win a 90-minute Supabase hackathon with a live demo: a shelter lists a pet, an adopter applies, the room donates, and a real feeder drops food on stage.

**Loop.** shelter adds pet → gallery updates live → adopter applies → shelter accepts → pet shows "Adoptado". Separately: anyone donates (simulated payment, no sign-in) → `feedings` row → ESP32 claims it, turns the servo, marks it done → the pet page shows each step live.

## Decisions

- Two sign-ins over one Supabase Auth (email + password, Google later). One login can hold a shelter profile and an adopter profile, kept separate (`profiles` is keyed by user and role).
- No adoption confirmation: the first request for an available pet adopts it (a trigger on `adoption_requests`).
- No shelter approval. One account owns one shelter.
- Security lives in the database: column grants + RLS. Changes that cross owners go through functions.
- Daily cap per pet (Argentina time) enforced inside `donate`; past it, or once adopted, money goes to the shelter's fund.
- The feeder authenticates with its own token (only its hash is stored). The demo feeder serves every shelter.
- A feeding that never reports back is marked failed, never retried, so food can't drop twice.
- Adopted pets stay public with a badge.

## Approaches considered

- **Realtime on the ESP32** vs **polling a function every 2 s**: polling picked; simpler and survives bad Wi-Fi.
- **Plain inserts for donations** vs **a `donate` function**: function picked; the cap can't be bypassed.

## Not now

Twitch, approval, staff roles, several photos per pet, real payments, map, AI profile, similar pets. `feedings.source` already allows `twitch` and `schedule`.

## Database calls for the frontend

| Need | Call |
|---|---|
| Pets with shelter | `from('pets').select('*, shelters(id, name, barrio, phone)')` |
| Donate | `rpc('donate', { p_pet_id, p_amount, p_donor_name })` → `{ outcome: 'feeding'\|'fund', feeding_id }`; amount 100–1,000,000 ARS |
| Feedings (public) | `from('feedings').select('*')` |
| Apply | `from('adoption_requests').insert({ pet_id, applicant_name, phone, housing, message })` (no other columns allowed; duplicate → error code `23505`) |
| My applications | `from('adoption_requests').select('*, pets(id, name, photo_url, status, shelters(name, phone))')` |
| Create or edit shelter | `from('shelters')` with only `name, barrio, description, phone` |
| Decide | `rpc('decide_adoption', { p_request_id, p_accept })` |
| Photo | `storage.from('pet-photos').upload('<shelter_id>/<uuid>.jpg', blob)`, then save `getPublicUrl` in `pets.photo_url` |

## Routes

`#/` gallery · `#/pet/<id>` · `#/login/shelter` · `#/login/adopter` · `#/shelter` · `#/me`
