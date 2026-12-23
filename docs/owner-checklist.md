# Owner checklist

Everything only the owner can do: accounts, keys, DNS, legal advice and content. Agents never do these, but a roadmap slice may be blocked on one. For a step-by-step script on a dashboard, ask an agent to run `/mattpocock-skills:wizard` on that item.

Also pending, content only the owner can supply: the rest of the **pet policy** (which animals and how many; extra charges for mess or damage are published, and `src/content/site.ts` promises pets in every room), the **dish list and prices** (`site.localFood.dishes` and `menu_items`), whether **Solkadhi** is served with meals, and **where to host the owner's private photos** (`photos/` is gitignored). Policy pages are needed for Razorpay activation: cancellation and refund is done (`/stays/golden-tide-retreat/policies`); terms, privacy and contact are still to come. Check each against the live site before assuming it is still open.

Golden Tide's room names, prices, phone, email and address are the owner's (migration 0014, 2026-12-22). **Still needed for the rooms:** how many guests each sleeps (every room is set to 2 until confirmed), bed type, view, and a photo set per room. Lunch and dinner prices are still the sample values.

| ID | Action | Blocks | Status |
|---|---|---|---|
| O-1 | **CA opinion (about 1 hour). Do this first.** (1) Settle Golden Tide's own GST registration and what its receipts must say. (2) Does the Platform owe GST under Section 9(5) when an unregistered stay takes bookings on a path under discovertarkarli.com, today and under the CGST (Amendment) Bill, 2026? (3) Does a listing with WhatsApp and call buttons fall within the Bill's advertising or listing exceptions, and does a flat fee keep it there? (4) If a Partner is registered or liable to be, does it alone owe the tax? (5) Can the owner stay unregistered while earning flat fees below the threshold, and does TCS apply if we never handle guest money? (6) What wording must unregistered and composition Partners' receipts carry? Save the general answers in `docs/research/gst-ca-opinion.md`, leaving out personal and business details (the repo is public). | Online booking for any Partner beyond Golden Tide, plan 06 slice 2 | todo |
| O-2 | **WhatsApp Business account for "Discover Tarkarli".** A dedicated phone number, Meta business verification, INR billing (required by 31 Dec 2026), and a display name. Store the credentials as env vars, as today. | Plan 06 slices 4–5 (sending automatic messages from the platform number) | todo |
| O-3 | **Template approval.** Submit the utility templates listed in plan 06 in English, Marathi and Hindi. | Plan 06 slice 5 | todo |
| O-4 | **Point goldentideretreat.com at the deployment.** Add the domain to the hosting project and set DNS records. | Plan 03 slice 6 (custom domain for Partner #1) | todo |
| O-5 | **Choose 2–3 pilot Partners**, ideally a second homestay, one Food partner and one Shop, plus 3 Public listings. | Plan 03 pilot, plan 04 content | todo |
| O-6 | **Brand inputs.** Approve a direction from the plan 04 prototype. Provide or approve photos (beach, water sports, fort, food). | Plan 04 slice 4 | todo |
| O-7 | **Hosting region move** (already planned): see the Hosting move section below. Best done before the first non-Golden-Tide Partner goes live. | none (recommended before pilot) | todo |
| O-8 | **Invite the first three accounts on production** (Golden Tide owner, Dada's Beach House owner, yourself as platform admin) with `npm run auth:invite` against the production database, as in [auth.md](auth.md#partner-and-staff-sign-in-authenticator-code-and-passkeys). Send each link privately. | Partners signing in on discovertarkarli.com | todo |
| O-9 | **Set up Google sign-in** ([steps](auth.md#todo-set-up-google-sign-in)). | Customers signing in, and businesses applying at `/partners` | todo |
| O-10 | **Optional: account email.** Open a Resend account, verify a sending domain, set `EMAIL_PROVIDER`, `EMAIL_FROM` and `RESEND_API_KEY` in Vercel, redeploy. | Emailed invites and application news (links and WhatsApp work without it) | todo |
| O-11 | **Staff alerts.** Create a Telegram bot and staff group ([steps](notifications.md#telegram-recommended-for-staff--free-instant)), set `TELEGRAM_BOT_TOKEN` in Vercel, and add the group under Admin → Settings → Notifications. Then make a test booking and check that the alert arrives. | Staff hearing about new bookings (needs O-8 first) | todo |
| O-12 | **Choose hosting plans that allow a commercial site** ([comparison](deployment.md#choosing-plans-for-a-commercial-site)), and a routine for database backups: the free database plan has none. | Taking real bookings | todo |
| O-13 | **Switch on photo uploads.** Add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to the host for production only, then redeploy. | Partners adding their own photos | todo |
| O-14 | **Policy pages:** approve the wording for privacy, terms, cancellation and refund, and contact. An agent can draft them; the rules are yours. | Google showing the app's name and logo at sign-in, and Razorpay activation | todo |

## Razorpay onboarding

> **Status: not started.** The site runs without Razorpay: bookings confirm immediately and staff collect the deposit offline. Online deposits switch on automatically once the keys below are set. Technical details of the integration: [payments.md](payments.md).

### Checklist
- [ ] 1. Create a Razorpay account
- [ ] 2. Generate **Test** API keys
- [ ] 3. Add the keys to the app (local + Vercel)
- [ ] 4. Add the webhook
- [ ] 5. Make a test booking and pay
- [ ] 6. Complete KYC / activation
- [ ] 7. Switch to **Live** keys

### 1. Create an account
Sign up at https://razorpay.com with email + phone. **Test mode works immediately**, with no documents and no real money.

### 2. Generate test keys
1. In the dashboard, make sure the toggle at the top says **Test Mode**.
2. **Account & Settings → API Keys → Generate Key**.
3. Copy the **Key ID** (`rzp_test_…`) and the **Key Secret**. The secret is shown only once; regenerate it if lost.

### 3. Add keys to the app
Local / production env file (`.env.production.local`, never committed):
```
RAZORPAY_KEY_ID=rzp_test_xxxxxxxx
RAZORPAY_KEY_SECRET=xxxxxxxxxxxx
```
Vercel:
```bash
npx vercel env add RAZORPAY_KEY_ID production
npx vercel env add RAZORPAY_KEY_SECRET production
npx vercel --prod
```
`settings.booking.paymentsEnabled` is already `true`, so payments activate as soon as the keys exist.

### 4. Webhook
Lets Razorpay confirm a payment even if the guest closes the browser.
1. Generate a secret: `openssl rand -hex 32`.
2. Dashboard → **Account & Settings → Webhooks → Add New Webhook**:
   - URL: `https://<your-domain>/api/webhooks/razorpay`
   - Secret: the value from step 1
   - Active events: `payment.captured`, `payment.failed`, `order.paid`
3. `npx vercel env add RAZORPAY_WEBHOOK_SECRET production` (same secret), then redeploy.

### 5. Test
Make a booking on the live site → **Pay deposit** → pay with UPI id `success@razorpay` (or `failure@razorpay` to test a failure). Check:
- the booking page shows **Confirmed** and "Deposit · paid"
- `select status, provider_payment_id from payments order by created_at desc limit 1;` shows `paid`
- Razorpay dashboard → Webhooks shows a successful delivery

### 6. KYC / activation (needed for real money)
Dashboard → **Activate account**. Typically: business type, PAN (individual or business), bank account for settlements, address proof, website URL (the Vercel/own domain), and GSTIN if registered. Also add business policies (terms, refund/cancellation, privacy, contact). Razorpay checks the website has these pages; see roadmap.

### 7. Go live
Switch the dashboard to **Live Mode** → generate live keys → replace `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` in Vercel → create the webhook again in Live mode (webhooks are per mode) → redeploy → make one small real payment and refund it.

## Hosting move to Mumbai

> **Status: not started.**
> Today the app runs on Vercel in **Tokyo (`hnd1`)**, next to the database on Supabase in **Tokyo (`ap-northeast-1`)**. (Checked 2026-12-22: the `x-vercel-id` response header reads `<edge>::<function region>::…`, and the second part is `hnd1`.) Guests and staff are in India, so both should move to **Mumbai**: Vercel `bom1` and Supabase `ap-south-1`. The app and database must end up in the **same region**, because every page makes several database round trips.

### Checklist
- [ ] 1. Decide which path applies: **A** (before launch, no real bookings) or **B** (after launch, real data)
- [ ] 2. Create the new Supabase project in Mumbai
- [ ] 3. Set up the schema (and copy data, path B)
- [ ] 4. Point Vercel at the new database and switch the function region to Mumbai
- [ ] 5. Deploy and verify
- [ ] 6. Retire the Tokyo project

> **Use path B.** Since migration 0014, production holds the owner's real rooms, prices and contact details. Path A would start again from the sample rooms and prices, so use it only for a throwaway copy.

---

### Prerequisites
- **A network that allows Postgres ports.** The home/office Wi-Fi blocks ports 5432 and 6543, so use a phone hotspot for any command that connects to the database. Vercel and GitHub steps work on any network.
- Vercel CLI logged in (`npx vercel whoami`).
- Path B only: `pg_dump`/`psql` matching the server's major version. Check it in Supabase → Settings → Infrastructure, then e.g. `brew install postgresql@17` and use `/opt/homebrew/opt/postgresql@17/bin/pg_dump`.

### 1. Create the Mumbai Supabase project
Supabase can't change an existing project's region, so you create a new project.
1. supabase.com → **New project** → Region **South Asia (Mumbai) — ap-south-1**. Save the database password.
2. **Connect** → copy two strings and replace `[YOUR-PASSWORD]` in each:
   - **Transaction pooler** (port `6543`): for the app and migrations.
   - **Session pooler** (port `5432` on the `pooler.supabase.com` host): for `pg_dump` (path B).
3. Put them in a new git-ignored file `.env.mumbai.local`:
   ```
   DATABASE_URL=<transaction pooler URI>
   SESSION_URL=<session pooler URI>
   ```

### 2A. Before launch: fresh schema + seed (no data copy)
> Not for production any more: it creates sample rooms and prices, and migration 0014 will not correct them. Use 2B.

On the hotspot:
```bash
node --env-file=.env.mumbai.local scripts/migrate.mjs
node --env-file=.env.mumbai.local scripts/seed.mjs
```
Re-apply any settings you changed in the old database (property details, notification recipients, prices). Then go to step 3.

### 2B. After launch: copy the data
1. **Pick a quiet window.** Bookings made during the copy would be lost. Tell staff not to take bookings for about 15 minutes.
2. Create the schema on the new database (hotspot):
   ```bash
   node --env-file=.env.mumbai.local scripts/migrate.mjs
   ```
3. Dump **data only** from Tokyo. Use the old project's **session pooler** URI, because `pg_dump` doesn't work through the transaction pooler:
   ```bash
   pg_dump "<TOKYO session pooler URI>" \
     --data-only --schema=public --exclude-table=schema_migrations \
     --disable-triggers --no-owner --no-privileges -f gtr-data.sql
   ```
4. Restore into Mumbai. `--disable-triggers` keeps the `booking_rooms` triggers from rewriting rows during the load. This needs the `postgres` role, which the Supabase session pooler user has.
   ```bash
   psql "$(grep ^SESSION_URL .env.mumbai.local | cut -d= -f2-)" -v ON_ERROR_STOP=1 -f gtr-data.sql
   ```
5. Verify row counts match, running this on **both** databases:
   ```sql
   select 'rooms', count(*) from rooms union all
   select 'bookings', count(*) from bookings union all
   select 'booking_rooms', count(*) from booking_rooms union all
   select 'booking_meals', count(*) from booking_meals union all
   select 'payments', count(*) from payments union all
   select 'notifications', count(*) from notifications union all
   select 'settings', count(*) from settings;
   ```
6. Delete `gtr-data.sql`: it contains guest personal data.

### 3. Point Vercel at Mumbai
1. Replace the database URL. The stdin pipe avoids printing the secret:
   ```bash
   npx vercel env rm DATABASE_URL production --yes
   grep ^DATABASE_URL .env.mumbai.local | cut -d= -f2- | tr -d '\n' | npx vercel env add DATABASE_URL production
   ```
2. Switch the function region:
   - In the repo: `vercel.json` → `"regions": ["bom1"]`, then commit.
   - In the dashboard: Vercel → Project → **Settings → Functions → Function Region → Mumbai, India (bom1)**. Set both, and only as part of the switch: moving the functions before the database would put them in different regions.
3. Update `.env.production.local` to the Mumbai URL, so local scripts target the new database.

### 4. Deploy and verify
```bash
npx vercel --prod          # or push to main if the GitHub integration is connected
```
- The build log should show `▶ Applying database migrations` → `migrations up to date`.
- Function region: `npx vercel logs --deployment golden-tide-retreat.vercel.app` → each entry should show `"region":"bom1"`.
- Speed: `curl -s -o /dev/null -w "%{time_total}\n" https://golden-tide-retreat.vercel.app/book` should be well under the current ~0.3–0.6s.
- Smoke test: open `/book`, check availability, open an existing booking's manage link (path B).
- If Razorpay is live: webhooks keep working, because the site URL hasn't changed.

### 5. Retire Tokyo
1. Keep the Tokyo project **paused** (Supabase → Settings → General → Pause project) for about a week as a fallback.
2. Then delete it. Delete `.env.mumbai.local` after merging its values into `.env.production.local`.
3. Update [deployment.md](deployment.md) and this file's status to **done**.

### Rollback
Put the old `DATABASE_URL` back in Vercel and redeploy. Path B: any bookings made in Mumbai after the switch must be re-entered manually in Tokyo, so decide quickly.
