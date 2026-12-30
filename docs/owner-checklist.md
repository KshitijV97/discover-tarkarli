# Owner checklist

Everything only the owner can do: accounts, keys, DNS, legal advice and content. Agents never do these, but a roadmap slice may be blocked on one. For a step-by-step script on a dashboard, ask an agent to run `/mattpocock-skills:wizard` on that item.

Each open item is also a GitHub issue labelled `owner-action` or `owner-decision`; [#47](https://github.com/KshitijV97/discover-tarkarli/issues/47) is the map. All accounts belong to the business account, not a personal one.

## Do these next
1. **Open Google sign-in to everyone:** fill in Google's Branding page and publish the app (O-9).
2. **Hosting move, stage 5:** after a quiet week, close Vercel and the two old databases (O-7). Follow [the steps](deployment.md#closing-the-old-hosting-stage-5).
3. **Staff:** invite the first accounts and set up the Telegram alert (O-8, O-11).
4. **Turn on account email** (O-10), and check that Cloudflare lets AI crawlers in (O-22). Book the CA (O-1).
5. **By 3 January:** finish the travel agent rate card, so calls can start on 5 January (O-21).

## Decisions waiting
Only these hold up current work. Questions for plans that have not started sit in that plan's issue, each with a default, and are asked when the plan starts.

| Decision | Recommended | Holds up |
|---|---|---|
| **Pilot Partners** (O-5): which 2 or 3? Does Dada's house want online booking or enquiries only? Does Hotel Vedansh want to be featured, and does it have a GSTIN? | Start both as enquiry listings | Proving demand; plan 11 S5 |
| **Policy wording** (O-14): terms and contact | An agent drafts, the owner approves | Razorpay activation |
| **Focus after Christmas** (ADR 031): which deferred plans come back? | Decide from bookings and enquiries, and before 1 April 2027 because of the Bill in ADR 019 | Plans 04, 05, 09, 10, 12, 14, 15 |

## Actions
| ID | Action | Blocks | Status |
|---|---|---|---|
| O-1 | **CA opinion (about 1 hour). Book it early.** (1) Settle Golden Tide's own GST registration and what its receipts must say. (2) Does the Platform owe GST under Section 9(5) when an unregistered stay takes bookings on a path under discovertarkarli.com, today and under the CGST (Amendment) Bill, 2026? (3) Does a listing with WhatsApp and call buttons fall within the Bill's advertising or listing exceptions, and does a flat fee keep it there? (4) If a Partner is registered or liable to be, does it alone owe the tax? (5) Can the owner stay unregistered while earning flat fees below the threshold, and does TCS apply if we never handle guest money? (6) What wording must unregistered and composition Partners' receipts carry? (7) Does suggesting cabs, rentals and activities in a WhatsApp chat, with only a contact link and no commission, make the Platform liable for GST on them? Save the general answers in `docs/research/gst-ca-opinion.md`, leaving out personal and business details (the repo is public). | Online booking for any Partner beyond Golden Tide, plan 06 slice 2 | todo |
| O-2 | **WhatsApp number for "Discover Tarkarli"**, shared by the Platform and Golden Tide: a new number, one Meta Business account and **no payment method** ([steps](#whatsapp-number)). Keep the access token off every host until plan 16 S2 is live and reminders can arrive (O-11 or O-10). | Guests using the WhatsApp agent (plan 16). Building S1 to S4 does not wait for it | todo |
| O-3 | **Template approval.** Submit the utility templates listed in plan 06 in English, Marathi and Hindi. Templates need a payment method, so this waits while the number has none (ADR 037). | Plan 06 slice 5 | todo |
| O-4 | **Point goldentideretreat.com at the deployment.** Add the domain to the hosting project and set DNS records. | Plan 03 slice 6 (custom domain for Partner #1) | todo |
| O-5 | **Choose 2–3 pilot Partners**, ideally a second homestay, one Food partner and one Shop, plus 3 Public listings. | Plan 03 pilot, plan 04 content | todo |
| O-6 | **Brand inputs.** Approve a direction from the plan 04 prototype. Provide or approve photos (beach, water sports, fort, food). | Plan 04 slice 4 | todo |
| O-7 | **Hosting move to Mumbai, high priority**: see [the section below](#hosting-move-to-mumbai). | Promoting the site (the current plan does not suit a business) | doing: stages 1 to 4 done; stage 5 after a quiet week |
| O-8 | **Invite the first accounts on production**: the Golden Tide owner, Dada's Beach House owner, and a platform admin. Once Google sign-in is live, use `/admin/team` and ask people to **sign in with Google**. Authenticator apps set up before the domain moved on 2026-12-24 must be set up again: send those people a new invite. Send each link privately. | Partners and staff signing in on discovertarkarli.com | todo |
| O-9 | **Set up Google sign-in.** Part of stage 1 of the move ([steps by hand](auth.md#todo-set-up-google-sign-in)). | Customers signing in, and businesses applying at `/partners`. Until the app is published, only named test users can sign in | doing: works for test users; publish the app |
| O-10 | **Account email** ([steps](#account-email)). The code and hosting set-up are ready; it needs an account and a key. | Emailed invites and application news (links and WhatsApp work without it) | todo |
| O-11 | **Staff alerts.** Create a Telegram bot and staff group ([steps](notifications.md#telegram-recommended-for-staff--free-instant)), set `TELEGRAM_BOT_TOKEN` on Google Cloud ([how](deployment.md#google-cloud-in-mumbai)), and add the group under Admin → Settings → Notifications. Then make a test booking and check that the alert arrives. | Staff hearing about new bookings (needs O-8 first) | todo |
| O-12 | **Database backups.** On 2026-12-30 the owner decided to have them only if they are free. The free database plan has none, and Google's free storage covers only three regions in the United States, so a daily copy kept in Mumbai is paid, though likely under one US cent a month at today's size. Look again when bookings grow or a price is accepted. | Recovering bookings if data is lost | parked |
| O-13 | **Switch on photo uploads.** Stage 2 of the move adds the storage address and key for production. | Partners adding their own photos | done |
| O-14 | **Policy pages:** terms and contact. An agent can draft them; the rules are yours. The privacy policy is at `/privacy`: once it is live, add it on Google's Branding page and publish the sign-in app (O-9). Cancellation, refund and pet charges are published at `/stays/golden-tide-retreat/policies`. | Razorpay activation | wording needed |
| O-15 | **Golden Tide's missing details:** bed type, view, and photos per room; lunch and dinner prices (still sample values); the dish list with prices; whether Solkadhi comes with meals; which pets and how many. | Correct prices and room pages | todo |
| O-16 | **Details and photos for Dada's Beach House and Hotel Vedansh.** Owner-approved photos, rooms, a starting rate, times and amenities. Their owners can enter these at `/console` once they can sign in (O-8) and uploads are on (O-13). | Useful listings for the pilots (plan 11 S2) | todo |
| O-17 | **Move remaining accounts to the business account:** list every service the project uses (domain registrar, GitHub, Supabase, Google Search Console) and change the owner of any that uses a personal address. Do GitHub after the hosting move, because deploys trust this repository. | One place to manage and recover everything | todo |
| O-18 | **Claude API key** for the WhatsApp agent: a Console account under the business account, with a monthly spending limit. Store the key on the host, never in chat or git. | Trying plan 16 S4 with the real model | todo |
| O-19 | **Other services to suggest in chat:** for each water sports, boat trip, produce, rental and cab business: name, WhatsApp number, prices, season, and permits, insurance or commercial licence where needed. They can also apply at `/partners`. | Plan 16 S6 | todo |
| O-20 | **Register as a Meta Tech Provider**, so Partners can connect their own numbers and pay Meta themselves. Check that India is supported for keeping the phone app on the same number. | Plan 16 S7 | todo, not urgent |
| O-21 | **Sell rooms through travel agents** ([steps](#travel-agent-sales)). | Plan 17 S1 | doing: call list and rate card drafted |
| O-22 | **Search and AI visibility** ([steps](runbook.md#search-and-ai-visibility)): check Cloudflare's rules for AI crawlers, and submit the sitemap to Google and Bing. | Being found in search and by AI assistants | todo |
| O-23 | **Save real calendar files from the portals** ([steps](#portal-calendar-files)). Needs a Golden Tide listing on each portal. | Plan 18 S8. Building S1 to S7 does not wait for it | todo |
| O-24 | **Channel manager answers in writing.** Ask the [four questions](plans/18-room-sync.md#paid-part-the-channel-manager) of Channex and one or two Indian vendors, then choose or drop it. | Plan 18 S9 to S12 (MakeMyTrip, Goibibo) | todo |

## Account email

> **Status: ready to switch on.** Resend's free plan was reported as 3,000 emails a month, 100 a day and one domain in late 2026. Check [its pricing](https://resend.com/pricing) when you sign up.

- [ ] 1. Open a Resend account with the business account and add the domain `discovertarkarli.com`.
- [ ] 2. Add the DNS records Resend shows to the domain in Cloudflare, as **DNS only**. Wait until Resend says the domain is verified.
- [ ] 3. Create an API key with sending access only.
- [ ] 4. In `infra/gcp/prod.auto.tfvars`, set `email_from = "Discover Tarkarli <hello@discovertarkarli.com>"` and add `RESEND_API_KEY` to `secrets`, then follow "Adding a key later" in [deployment.md](deployment.md#google-cloud-in-mumbai). It is the sixth secret, the last free one.
- [ ] 5. Open `/admin/team`. It says that invites are emailed. Invite an address of your own to test.

Replies to that address go nowhere, because the domain has no mailbox.

## WhatsApp number

> **Status: not started.** For the WhatsApp agent (plan 16, ADR 037). One number serves the Platform and Golden Tide.

- [ ] 1. Get a new number that can receive an SMS or a call. Do not register it on WhatsApp.
- [ ] 2. Create a Meta Business account with the business account. Use the name Discover Tarkarli and the website discovertarkarli.com.
- [ ] 3. At developers.facebook.com, create an app and add the WhatsApp product. If asked for a currency, choose INR.
- [ ] 4. Add and verify the number, with the display name "Discover Tarkarli". Meta reviews the name.
- [ ] 5. Start business verification if Meta asks for it.
- [ ] 6. Do **not** add a payment method. Meta then stops at the 1,000 free replies a month instead of charging.

- [ ] 7. Check that the WhatsApp account's time zone in Meta is India (Asia/Kolkata). The free replies start again at midnight there. If it differs, change it under Admin → Settings → WhatsApp replies.

**Do not set `WHATSAPP_ACCESS_TOKEN` on a host until plan 16 S2 is live there.** Older versions send automatic booking messages on WhatsApp as soon as it is there, which would use up the free replies. Before setting it, make sure the reminder at 950 replies can reach you: set up Telegram (O-11) or account email (O-10).

**Receiving messages** is built (plan 16 S1) and needs three other values: `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET` and `WHATSAPP_WEBHOOK_VERIFY_TOKEN`. In the Meta app, set the webhook to `https://discovertarkarli.com/api/webhooks/whatsapp` and subscribe to `messages`. Wait until staff can read chats (S3) before giving guests the number: until then nobody would see what they write.

## Travel agent sales

> **Status: prepared, no agent contacted yet.** For plan 17 (ADR 038). The call list and rate card are in the owner's private documents.

Before the first call:
- [ ] 1. Golden Tide's operator agrees to the agent commission. Do not call before this.
- [ ] 2. Complete the rate card: lunch and dinner prices (also O-15), the date the rates are valid until, the largest group, and the contact name and phone number for agents. The owner plans to give these on 3 January 2027.
- [ ] 3. Check that rooms sold by phone or on other sites are blocked in the calendar, first for the 23 to 26 January 2027 weekend.
- [ ] 4. Add an email signature with name, property, phone and website. Send a test to a Gmail and an Outlook or Yahoo address, and check that both reach the inbox.

From Tuesday 5 January 2027:
- [ ] 5. Call about 10 agents a week, Tuesday to Thursday, late morning. Record each result in the call list.
- [ ] 6. Email the rate card the same day to agents who ask for it: at most 5 a day in the first week, then 10. Follow up once after 3 to 4 working days, then stop. Stop at once when someone says no.
- [ ] 7. In late February, offer summer holiday dates to the agents who replied.

Send from the business account, never a personal address. An agent may draft and send these emails only after the owner approves each batch.

## Portal calendar files
For O-23. It shows what each portal really sends, which nobody outside can check for us. Do it for Airbnb, Booking.com and Agoda, whichever you have.

1. On the portal, make sure one room has a real or test booking, and one other date you closed by hand.
2. Find the calendar link of that room ("export calendar"), open it in a browser and save the file. Save it again the next day.
3. Write down which dates are the booking and which you closed yourself, and the menu words you used to get there.
4. Put a link from another calendar into the portal ("import calendar"), wait until its dates show, then save the portal's own file once more. This shows whether the portal repeats dates it read from elsewhere.
5. Keep the files in your private documents and show them to the agent when S8 starts. **Never put them, or the links, in this repository or a GitHub issue:** it is public, and anyone with a link can see when the room is taken.

## Razorpay onboarding

> **Status: not started.** The site runs without Razorpay: bookings confirm immediately and staff collect the deposit offline. Online deposits switch on automatically once the keys below are set. Technical details of the integration: [payments.md](payments.md).

### Checklist
- [ ] 1. Create a Razorpay account
- [ ] 2. Generate **Test** API keys
- [ ] 3. Add the keys to the app (local + Google Cloud)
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
Live site: add `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` on Google Cloud, following "Adding a key later" in [deployment.md](deployment.md#google-cloud-in-mumbai).

`settings.booking.paymentsEnabled` is already `true`, so payments activate as soon as the keys exist.

### 4. Webhook
Lets Razorpay confirm a payment even if the guest closes the browser.
1. Generate a secret: `openssl rand -hex 32`.
2. Dashboard → **Account & Settings → Webhooks → Add New Webhook**:
   - URL: `https://<your-domain>/api/webhooks/razorpay`
   - Secret: the value from step 1
   - Active events: `payment.captured`, `payment.failed`, `order.paid`
3. Add `RAZORPAY_WEBHOOK_SECRET` (same secret) on Google Cloud, the same way as the keys.

### 5. Test
Make a booking on the live site → **Pay deposit** → pay with UPI id `success@razorpay` (or `failure@razorpay` to test a failure). Check:
- the booking page shows **Confirmed** and "Deposit · paid"
- `select status, provider_payment_id from payments order by created_at desc limit 1;` shows `paid`
- Razorpay dashboard → Webhooks shows a successful delivery

### 6. KYC / activation (needed for real money)
Dashboard → **Activate account**. Typically: business type, PAN (individual or business), bank account for settlements, address proof, website URL (discovertarkarli.com), and GSTIN if registered. Also add business policies (terms, refund/cancellation, privacy, contact). Razorpay checks the website has these pages; see roadmap.

### 7. Go live
Switch the dashboard to **Live Mode** → generate live keys → replace `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` on Google Cloud → create the webhook again in Live mode (webhooks are per mode) and replace its secret too → redeploy → make one small real payment and refund it.

## Hosting move to Mumbai

> **Status: started, high priority (ADR 035).** The database and photos are in Mumbai since 2026-12-23. Since 2026-12-24 discovertarkarli.com is served by Google Cloud Run in Mumbai, through Cloudflare. The copy on Vercel stays up as the way back until stage 5. All accounts belong to the business account, not a personal one.

Stages 1 to 4 are done. An agent prepares the last stage with the owner. Until stage 5, every merge to `main` deploys to both Vercel and Google Cloud, and both use the same database.

- [x] 1. **Google Cloud and sign-in.** Business Google account, project, billing, spend cap, OAuth client. Google sign-in goes live on the current site.
- [x] 2. **Database.** New Supabase project in Mumbai, copy the data and photos, and point the current site at it. The current site's functions move from Tokyo to Mumbai in the same step, so they stay next to the database. From here there is one database, so no booking can be lost in later stages.
- [x] 3. **Site.** `infra/gcp` is applied, `main` deploys to it, and it passed its checks on Google's own address while the current site stayed up.
- [x] 4. **Domain.** DNS for discovertarkarli.com is on Cloudflare, `infra/edge` is applied, and `http://` links go to `https://`. The daily job runs on Google Cloud and is removed from Vercel.
- [ ] 5. **Close down.** After a quiet week: remove the Vercel project, pause and then delete the two old Supabase projects (one holds the database, the other the photos).

**Good to know**
- Home and office Wi-Fi may block the database ports (5432 and 6543). Use a phone hotspot for stage 2.
- Supabase cannot change a project's region, which is why a new project is needed.
- The new site has a new `AUTH_SECRET`: everyone must sign in again, and anyone who uses an authenticator app must be invited again. Google sign-in is not affected.
- During stage 2, take no bookings for a few minutes while the final copy runs.
- **Going back:** until stage 5, the domain can go back to Vercel ([steps](deployment.md#3-custom-domain)). Both copies use the same database, so no booking is lost.
