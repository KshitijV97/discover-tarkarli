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
| O-7 | **Hosting move to Mumbai, high priority**: see the section below. | Promoting the site (the current plan does not suit a business) | doing |
| O-8 | **Invite the first three accounts on production** (Golden Tide owner, Dada's Beach House owner, yourself as platform admin) with `npm run auth:invite` against the production database, as in [auth.md](auth.md#partner-and-staff-sign-in-authenticator-code-and-passkeys). Send each link privately. | Partners signing in on discovertarkarli.com | todo |
| O-9 | **Set up Google sign-in** ([steps](auth.md#todo-set-up-google-sign-in)). | Customers signing in, and businesses applying at `/partners` | todo |
| O-10 | **Optional: account email.** Open a Resend account, verify a sending domain, set `EMAIL_PROVIDER`, `EMAIL_FROM` and `RESEND_API_KEY` in Vercel, redeploy. | Emailed invites and application news (links and WhatsApp work without it) | todo |
| O-11 | **Staff alerts.** Create a Telegram bot and staff group ([steps](notifications.md#telegram-recommended-for-staff--free-instant)), set `TELEGRAM_BOT_TOKEN` in Vercel, and add the group under Admin → Settings → Notifications. Then make a test booking and check that the alert arrives. | Staff hearing about new bookings (needs O-8 first) | todo |
| O-12 | **Database backups:** agree a routine. The free database plan has none. The hosting plan itself is chosen (ADR 035). | Taking real bookings | todo |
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

> **Status: started, high priority (ADR 035).** Today the site runs on Vercel and Supabase, both in Tokyo. It moves to Google Cloud Run and a new Supabase project, both in Mumbai. All accounts belong to the business account, not a personal one.

Agents hand over a runbook for each stage. Each one leaves a working site.

- [ ] 1. **Google Cloud and sign-in.** Business Google account, project, billing, spend cap, OAuth client. Google sign-in goes live on the current site.
- [ ] 2. **Database.** New Supabase project in Mumbai, copy the data and photos, and point the current site at it. The current site's functions move from Tokyo to Mumbai in the same step, so they stay next to the database. From here there is one database, so no booking can be lost in later stages.
- [ ] 3. **Site.** Apply `infra/gcp`, deploy from `main`, and test on Google's own address while the current site stays up.
- [ ] 4. **Domain.** Move DNS for discovertarkarli.com to Cloudflare and apply `infra/edge`. above.com must allow custom nameservers first (its account verification).
- [ ] 5. **Close down.** After a quiet week: remove the Vercel project, pause and then delete the two old Supabase projects (one holds the database, the other the photos).

**Good to know**
- Home and office Wi-Fi may block the database ports (5432 and 6543). Use a phone hotspot for stage 2.
- Supabase cannot change a project's region, which is why a new project is needed.
- A new `AUTH_SECRET` means everyone who uses an authenticator app must be invited again. Google sign-in is not affected.
- During stage 2, take no bookings for a few minutes while the final copy runs.
- **Going back:** until stage 5, point `DATABASE_URL` and the domain back. Bookings made in Mumbai by then must be copied back first.
