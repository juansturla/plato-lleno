# Plato Lleno: production release

**Intent.** Turn the hackathon demo into a site Rosario shelters can really use: shelters are vetted by an admin, adoptions are decided by the shelter, adopters apply without creating an account, and donations are real payments that go straight to each shelter.

Builds on [2026-12-10-plato-lleno-design.md](2026-12-10-plato-lleno-design.md). Where they disagree, this one wins.

## Decisions

- **Shelters need admin approval; adopters don't.** A new shelter is `pending` and invisible to the public until an admin approves it.
- **Admins** are listed in a private table, added only by SQL, and must use a two-step sign-in (MFA) to act.
- **The shelter decides every adoption.** Instant adoption is removed. The phone number stays required when applying.
- **Adopters don't see an account screen.** The first application creates a Supabase anonymous session in the background. They can save their applications with an email, to keep them across devices.
- **Donations buy food or treatments.** They go to the shelter, optionally for a specific pet and purpose.
- **Payments go straight to each shelter** through Mercado Pago in marketplace mode. The platform never holds donated money.
- **Maintenance fee:** shelters pay it, never donors. It is a suggested percentage based on how much the shelter receives. It is applied automatically, and the shelter can lower it to 0. It covers hosting and the database only: no profit.
- **The feeder is kept, switched off.** Its code and firmware stay for a future version with live video and animal recognition.
- **Production runs on a new, clean Supabase project.** The current project becomes staging or demo.

## 1. Shelter approval and admin

### Data

- `private.admins (user_id uuid primary key references auth.users)`.
- `is_admin()` returns true for a listed admin whose session used MFA (`auth.jwt() ->> 'aal' = 'aal2'`). It lives outside `public`, so it can't be called through the API.
- `shelters` gains:
  - `status`: `pending | approved | rejected | suspended`, default `pending`;
  - `reviewed_by`, `reviewed_at` and `review_note`;
  - verification details: contact person, address, links (social, website), and an optional CUIT or registration number.

  Owners can't write `status` or the review columns.
- `pets` gains `hidden_at` and `hidden_reason`, so an admin can take down one pet.
- `admin_actions (id, admin_id, action, target_type, target_id, note, created_at)` records every admin action. Only admins can read it, and no one can update or delete it.
- `reports (id, target_type, target_id, reason, reporter_id, created_at, resolved_at)` holds abuse reports from the public and from shelters.

### Rules

- The public sees only approved shelters, and only their pets that aren't hidden. Owners see their own shelter whatever its status. Admins see everything.
- Adding pets, uploading photos, receiving applications and receiving donations all require an approved shelter.
- `impact_stats` counts approved shelters only.
- Shelter profiles and shelters can't be created by anonymous sessions (`(auth.jwt() ->> 'is_anonymous')::boolean is not true`).
- Admin actions are functions that check `is_admin()` and write to `admin_actions`:
  - `approve_shelter`, `reject_shelter(note)`, `suspend_shelter(note)`, `restore_shelter`;
  - `hide_pet(note)`, `unhide_pet`;
  - `suspend_user(note)`, which also covers anonymous adopters;
  - `resolve_report`.

### App

- `#/admin` (route guarded in the app and enforced by the database):
  - **Queue:** pending shelters, oldest first, with live updates and all details. Approve, reject (reason required) or suspend.
  - **Reports:** open reports with the reported item, resolved by hiding, suspending or dismissing.
  - **Search:** shelters and users by name or email, with their history.
  - **Audit log:** read-only.
- **Admin dashboard:**
  - shelters by status;
  - pets by status;
  - applications and adoptions per week;
  - donations received and maintenance fees collected per month;
  - shelters waiting more than 48 h;
  - approved shelters with no pets.
- **Shelter dashboard while not approved:** "Tu refugio está en revisión", the details sent, and after a rejection, the reason and a way to correct and resubmit.
- **Emails to the shelter** when it is approved, rejected or suspended.

## 2. Adoption decided by the shelter

- Drop the `adopt_on_request` trigger. A new application stays `pending`.
- `decide_adoption` (already built and tested) accepts or rejects. Accepting marks the pet adopted and rejects the other pending applications.
- Add an "in progress" state, so a shelter can say it's talking to someone: `pets.status` gains `in_process`. Pending applications still keep coming in.
- Adopters can withdraw a pending application.
- **Notifications:**
  - The shelter gets an email for each new application.
  - The adopter sees the decision live on the pet page and in "Mis solicitudes", and gets an email if they saved one (section 3).
- **New wording:** "El refugio va a revisar tu solicitud y te va a llamar". Remove every "se confirma en el momento".
- Shelters can mark an application as spam. It is rejected and a report is filed.

## 3. Adopters without accounts

- **Turn on anonymous sign-ins and a CAPTCHA (Turnstile).**
  - The first application calls `signInAnonymously` with the CAPTCHA token.
  - The adopter profile is created automatically on that first application.
- **The database rules stay as they are.** `applicant_id` is still `auth.uid()`, and `unique (pet_id, applicant_id)` still blocks applying twice.
- **Limits**, enforced in the database: at most 5 applications per session per day, and at most 5 per phone number (digits only) per day.
- **The adopter sign-in page is removed.** "Quiero adoptar" goes to the gallery.
- **"Mis solicitudes"** shows the session's applications, plus a box: **"Guardá tus solicitudes con tu correo"**.
  - The email is added to the anonymous user (`updateUser({ email })`), which sends a confirmation link. Once confirmed, it's a normal account: sign in from any device with a one-time link (magic link), and decision emails go to that address.
  - If the email already belongs to an account, the adopter signs in to that account first. A server function then moves the anonymous session's applications to it, after checking that the person controls both.
- **Cleanup:** anonymous users with no applications are deleted after 30 days.

## 4. Donations and payments

### What a donation is

- A donation goes to a shelter. Optional fields:
  - `pet_id`;
  - `purpose`: `food` (comida) or `treatment` (tratamiento), default `food`.
- No sign-in. The donor name is optional, as today.
- `donations` gains:
  - `status`: `pending | approved | refunded | charged_back`;
  - `mp_payment_id` (unique) and `fee_amount`;
  - `purpose`.

  Totals and the shelter's activity count `approved` only.
- Deleting a pet or a user never deletes donations. Pets are archived instead of deleted; `donations` and `adoption_requests` use `restrict` or `set null`, never `cascade`.

### Mercado Pago marketplace

1. **Connect.** An approved shelter connects its Mercado Pago account from its dashboard (Mercado Pago OAuth). The access and refresh tokens are stored encrypted in Supabase Vault, are readable only by server functions, and are refreshed before they expire.
2. **Pay.** The donate button calls a server function (Edge Function `create-donation`), which:
   1. checks the shelter is approved and connected;
   2. creates a `pending` donation;
   3. creates the payment on the shelter's account with `marketplace_fee` set to the fee;
   4. returns the checkout link.
3. **Confirm.** Mercado Pago's notification reaches the `mp-webhook` Edge Function. It checks the signature, fetches the payment from Mercado Pago, and updates the donation status. The browser never writes a donation.
4. **Refunds and chargebacks** update the status, and totals follow.
5. **Until this is live, donating is off.** Today's `donate` function writes donations without any payment behind them.

### Suggested maintenance fee

- The fee is a percentage of each donation, deducted automatically by Mercado Pago (`marketplace_fee`) and sent to the platform's account.
- **It is suggested by volume:** the dashboard suggests a rate based on how much the shelter received in the last 30 days, so small shelters pay nothing.
  - Starting tiers, to adjust once hosting costs are known: under ARS 100.000 a month, 0%; up to ARS 1.000.000, 2%; above that, 3%.
  - The tiers live in one table, so they can change without a release.
- **The shelter has the final say.**
  - `shelters.fee_percent` starts at the suggested rate.
  - The shelter can lower it, down to 0, at any time.
  - When its tier changes, the dashboard suggests the new rate; nothing changes without the shelter's OK.
- **Transparency:** the dashboard says "Aporte para mantener el sitio, sin fines de lucro" and shows what it paid each month. The admin dashboard compares total fees with hosting costs.
- **To check with an accountant:** the tax registration for collecting fees, and the receipt and message wording, which should say the money goes to the shelter.

## 5. Feeder: kept, switched off

- Keep `devices`, `feedings`, `claim_feeding`, `complete_feeding`, `firmware/` and `feeder:sim`.
- Revoke public access to `claim_feeding` and `complete_feeding` until the feeder returns.
- A donation creates a feeding only if its shelter has an active feeder. The daily portion cap applies only then.
- The bowl and the live meal feed show only for shelters with a feeder.
- **Later:** the feeder per shelter, live video, recognizing animals with AI.

## 6. Other production work

### Security and access

- Read public shelter data through specific columns or a view: never `owner_id`.
- Move `owns_shelter`, `owns_pet` and `has_role` out of `public`.
- Photos: let the owner replace and delete them, and clean up photos of deleted pets.
- Let people edit their profile name.
- Raise the minimum password length to 8. Add a CAPTCHA on shelter sign-up, sign-in and password reset.

### Email and accounts

- Email confirmation on for shelter accounts.
- Our own email sender (Resend, SES or similar).
- Password reset flow (missing today).
- Production site URL and redirect URLs for Google and GitHub sign-in.

### Legal (Ley 25.326)

- Privacy policy and terms, with consent when applying, donating and creating a shelter.
- Account deletion and data export.
- Delete phone numbers from closed applications after 12 months.
- Check whether the database has to be registered with the AAIP.

### Cleanup from the hackathon

- Remove the restocking job, `private.animals`, `private.animal_names`, `shelters.restock_below` and `supabase/tests/restock.sql`.
- Remove the sample data, the stock photos and the demo footer.
- Rewrite the README and `CLAUDE.md` for production.

### Testing and CI

- Database tests against a local `supabase start`, replacing `check:access` against the real project. Cover every rule above.
- GitHub Actions runs `test`, `lint`, `build` and the database tests.
- Migrations go to staging, then production, from CI.

### Operations

- Paid Supabase plan for daily backups and point-in-time restore. Rehearse one restore.
- Front-end error tracking, alerts on database and Edge Function errors, and an uptime check.
- Gallery pagination and filters, and live updates limited to the rows on screen.
- Indexes on `adoption_requests(pet_id)` and `donations(pet_id)`.
- Custom domain and security headers (CSP, HSTS).

## Order

1. New production project, and the hackathon cleanup.
2. Shelter-decided adoptions, and shelter approval with the admin panel, dashboard and MFA.
3. Adopters without accounts, with CAPTCHA, limits, the spam button and saving by email.
4. Email sender, password reset and notifications.
5. Access-rule tightening, legal pages, tests and CI.
6. Mercado Pago with the suggested fee. Donating stays off until it's done.
7. Operations, then the "Later" list.

## Later

- Shelter needs with a goal ("Operación de Lupe: $80.000") that donations can point to.
- Previews when a pet is shared on WhatsApp (path routes).
- Several staff per shelter, several photos per pet.
- Decide whether to keep the fireworks and the impact page.
- The feeder, live video, animal recognition.
