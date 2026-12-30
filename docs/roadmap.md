# Roadmap

The one place for **what is built, what is in flight and what is planned**. Behaviour of built features lives in the reference docs ([README.md](README.md)); this file never describes how something works, only where it stands.

Backlog as GitHub issues: **[#47 START HERE](https://github.com/KshitijV97/discover-tarkarli/issues/47)** (labels `plan`, `owner-decision`, `owner-action`, `blocked`, `p1-next`, `p2-soon`, `p3-later`; deferred plans are `p3-later`). This file is the source of truth for scope and slice status; the issues are the to-do view.

> The detailed PRDs, designs and legal notes that used to sit in `docs/plans/` and the one-doc-per-idea files were folded into this page on 2026-12-07. Nothing was lost: read an old file with `git show b9021ab:docs/plans/NN-<name>.md` (or `b9021ab:docs/<name>.md`). Before building a planned item, recover its old PRD and refine it into the slice list below. One plan has its own file, because it is written for a smaller coding model to follow step by step: [plan 18](plans/18-room-sync.md) (ADR 042).

## Direction
discovertarkarli.com is a destination marketplace for stays, food and experiences on the Tarkarli / Malvan coast, with local businesses as **Partners**. Golden Tide Retreat is Partner #1. See [vision.md](vision.md), [GLOSSARY.md](../GLOSSARY.md), ADRs 018, 019 and 031 in [decisions.md](decisions.md).

## Built
- **Booking core:** live availability and calendar, multi-room, occupancy, DB-enforced no double-booking, meals with cutoff, price snapshots, GST-exclusive pricing, configurable deposit.
- **Cancellation and pet policy:** a public page for Golden Tide, linked from the footer, the pets section, the booking flow and each booking page. Refunds are still made by hand.
- **Payments:** Razorpay deposits (orders, checkout, signature check, webhook, holds, late payments). Online payment switches on once keys are set (see the [owner checklist](owner-checklist.md)).
- **Notifications:** Telegram, SMS (MSG91/Twilio); outbox, dedupe, retries; daily balance reminders and kitchen summary.
- **Site:** animated redesign, real property photos, link previews (Open Graph, canonical URLs), production on discovertarkarli.com.
- **Marathi and Hindi:** guest pages follow the browser or phone language, with English as the default and a switch in the menu (ADR 036). Legal pages, sign-in for staff, the Partner application, the console, admin and messages stay in English.
- **Sign-in and roles:** Auth.js with Google, `/account`, staff and admin roles from env allow-lists. Invited Partner owners, staff and platform admins sign in with an authenticator-app code or a passkey, through one-time setup links (`npm run auth:invite`), with Partner memberships and a first `/console` (ADR 028). Platform admins invite and remove people from `/admin/team`, by link, WhatsApp or optional email (ADR 029).
- **Partner self-onboarding:** `/partners` and `/partners/apply` (save, resume, status), review at `/admin/applications`; approval publishes a listing and gives the applicant the console. Food, shop and experience listings have pages at `/local/<slug>` (ADR 030).
- **Listing editor:** a Partner owner edits their own rates, text, contact details and map link at `/console/<slug>/listing`, live on save (ADR 033). They add, order and remove up to 12 photos at `/console/<slug>/photos` (ADR 034); uploads switch on once the storage keys are set (O-13).
- **Admin (`/admin`):** overview, bookings, booking detail (check-in/out, cancel, change dates/rooms/guests/meals), desk payments, notes, message log with resend, rooms and menu editors, settings editor with audit log, notifications editor, theme editor. See [admin.md](admin.md).
- **Quality foundation:** pre-push hook, CI, unit tests, integration tests on real Postgres, HTTP smoke script, Playwright E2E sanity and regression suites on a fresh database; unit tests and E2E sanity are required to merge. See [testing.md](testing.md).
- **Being found:** sitemap, schema.org facts, `/llms.txt`, better titles, and four area guides at `/guides` (ADR 041). The owner still has to check Cloudflare and submit the sitemap (O-22).
- **Travel agent page:** `/travel-agents`, with rooms, live availability and a request for the rate card. No agent rates or commission are shown.
- **Partner activity page:** views and taps per day at `/console/<slug>/activity`, for owners and staff.
- **Partner console (first cut):** `/console` shows each Partner's listing state, and its page views and taps in the last 30 days, with links to edit its listing and photos.
- **Mumbai hosting:** the database, photos and site are in Mumbai. discovertarkarli.com reaches Google Cloud Run through Cloudflare, deployed from `main` and set up as code (ADR 035). The daily job runs there too. The copy on Vercel stays as the way back until stage 5.
- **Partners layer:** Partners #2 and #3 (Dada Vengurlekar's Beach House, Hotel Vedansh) on a landing page through `partners`/`listings` (ADR 022); owner on/off switch from `/admin/partners`, `npm run partner:status` or SQL (ADR 023); WhatsApp and call tap tracking through counted `/go/` redirects, stored in `usage_events`. Views of each listing's page are counted too, with daily totals for every Partner.
- **Golden Tide real details:** the owner's room names, prices, capacities and contact details replace the sample data, with a WhatsApp button on its card. Beds and views are still to come ([owner checklist](owner-checklist.md)).
- **Tenancy core (plan 01, S1 to S4):** `partner_id` on every Partner-owned table, request-scoped Partner context, row-level security under the `app_partner` role, and the standing isolation suite. Golden Tide runs as Partner #1 unchanged.
- **Performance quick wins:** fonts served from the repo's own packages, cheaper hero preload, per-request settings dedupe.

## Owner actions (not code)
Tracked in [owner-checklist.md](owner-checklist.md): the order to do them in, the actions O-1 to O-24, the decisions waiting, and the Razorpay and hosting steps. Most open ones are also GitHub issues; where they differ, the checklist is right.

## What comes next
The order of work from 24 December 2026. Steps 1 to 3 follow decisions already made. Step 4 is a **proposal**: the owner decides it at the review ([#84](https://github.com/KshitijV97/discover-tarkarli/issues/84)), and nothing in it starts before its condition is met.

**Where the Christmas scope stands:** build items 1 and 2 are done, and so are the first part of item 3 (listing views and daily totals) and the first two slices of the WhatsApp agent. The rest of item 3 and items 4 to 6 were not built by Christmas and carry over in the same order.

| Step | When | Owner | Agents build |
|---|---|---|---|
| **1. Safe to take real bookings** | Now | Publish Google sign-in (O-9); close down the old hosting after a quiet week, stage 5 (O-7); staff accounts and Telegram alerts (O-8, O-11); room and meal details (O-15) | Stage 5 with the owner. Backups are parked (O-12) |
| **2. Bring in guests** | January 2027 | Finish the rate card by 3 January and call agents from 5 January (O-21); choose the pilots (O-5) and get their photos and rates (O-16); book the CA (O-1) | The Partner activity page (plan 13 S3) and area guides with a sitemap (plan 04 S5), both `done`; "became a booking" (plan 13 S5); admin on a phone |
| **3. Answer guests faster** | After the staff alerts work | WhatsApp number (O-2), Claude API key (O-18) | Staff chat screen (plan 16 S3), then drafts that staff approve (S4). Do not give guests the number before S3 is live |
| **4. Review, then widen** | After some weeks of real numbers, and before 1 April 2027 because of the Bill in ADR 019 | Answer the questions below | Only what the answers support |

**Questions for the review**
1. Did Golden Tide get bookings on the site, and how many room-nights came through travel agents?
2. Did each pilot get 20 to 30 enquiries a month, confirmed by the Partner?
3. What did the CA say about online booking for other stays (O-1)?

**What each answer leads to (proposed)**

| If | Then start |
|---|---|
| A second stay meets the [gate](#focus-ready-by-christmas-25-december-2026-adr-031) | Online booking for Partner #2 (plan 03 S3, plan 06 S1, plan 11 S5). This may start before the review |
| Agents have brought 5 completed stays | Travel agents in the admin (plan 17 S2, then S3 and S4) |
| WhatsApp drafts prove reliable | Automatic replies (plan 16 S5), then other services (S6, needs O-19) |
| Staff spend real time chasing deposits | Razorpay keys (policy pages first, O-14), then refunds and the GST invoice |
| Pilots get enquiries and want more | Featured slots (plan 03 S7), category pages, the rest of plan 02 |
| Demand is not proven | Fix listings, guides and agent sales first. Nothing deferred comes back |

Everything else keeps the state shown in the plans below.

## Focus: ready by Christmas (25 December 2026, ADR 031)
The owner moved the date from 22 March 2027 to Christmas on 2026-12-22. The scope is unchanged; the order below is the order to cut from the bottom if time runs out.

**The test for all work:** does it help Golden Tide take bookings, or prove demand with 2 to 3 pilot Partners? If not, it waits.

**First, clear the blockers.** Owner tasks, in the [owner checklist](owner-checklist.md):
1. Hosting and database move to Mumbai (O-7, high priority): stages 1 (Google Cloud, sign-in), 2 (database and photos, photo uploads), 3 (the site on Cloud Run) and 4 (the domain and the daily job) are done. Stage 5, closing Vercel and the old databases, follows after a quiet week. Google sign-in works for test users until the owner publishes the app (O-9).
2. Staff can sign in and are told about new bookings (O-8, O-11).
3. Tax: settle Golden Tide's own GST position, then the Platform's (O-1).
4. A backup routine for the database (O-12): parked by the owner on 2026-12-30.

**Then build, in this order:**
1. **Tax profile** (plan 06 S2): an unregistered or composition Partner's prices carry no GST. `done` (ADR 032). A receipt or GST invoice waits until Golden Tide needs it.
2. **Listing editor with photos** (`done`) for a Partner's own details and rates (plan 11 S4, with the parts of plan 07 it needs), designed for a phone first.
3. **Listing views next to taps** (plan 13 S2, `done`), then the Partner activity page (S3, `done`) and "became a booking" (S5). Taps alone do not prove a message was sent.
4. **A few area guides** that bring search traffic to listings (a thin first cut of plan 04 S5, English only). `done`
5. **Admin on a phone:** today's arrivals and marking a room as booked, each within 10 seconds on a slow mobile connection.
6. **Online booking for Partner #2** (`resolvePartner()` by path, plan 03 S3, plus that Partner's payment and message settings). Starts only when the gate below is met.

**Alongside, and the first to cut:** the WhatsApp agent for Golden Tide, up to drafts that staff approve ([plan 16](#plan-16-whatsapp-agent) S1 to S4, ADR 037).

**Also alongside, by the owner and not code:** selling Golden Tide's rooms through travel agents from 5 January 2027 ([plan 17](#plan-17-travel-agent-bookings) S1, O-21).

**Gate for a second bookable Partner:** real room photos, rates, a commitment to use it, and GST-registered or liable to be, unless the CA advises otherwise.

**Payments and messages until then:** offline. Bookings confirm at once, staff arrange the deposit by UPI and WhatsApp, and staff alerts go by Telegram. Razorpay and WhatsApp Business setup can continue in the background, but nothing waits for them.

**What to measure once it is live:** Golden Tide bookings made on the site, and room-nights sold through travel agents; enquiries per pilot Partner per month (target 20 to 30, checked with the Partner); listing views that lead to a tap.

**Deferred** until the owner reviews the focus after Christmas: plan 05 (offline PWA), plan 09 (site builder), plan 12 S2 onwards (MCP server), à la carte ordering, produce shop, other destinations, and Razorpay Route or any split payments. Also waiting, because they do not pass the test: plans 10, 14 and 15, the rest of plan 04, feature flags, the on-site AI assistant and SaaS billing. **Exceptions:** plan 16 S1 to S4 (ADR 037), plan 17 S1 (ADR 038) and plan 18 S1 to S8 (ADR 042).

## Platform and marketplace plans
Every slice must be finishable alone in one session and proved by tests with `TC-<FEATURE>-<NN>` ids. A plan is **Draft** (open questions remain, do not implement), **Ready** (agents may start), **In progress** or **Deferred** (do not start until the owner lifts it). Slice states: `todo`, `doing`, `in review`, `done`, `blocked: <reason>`.

| # | Plan | Status | Depends on | Slices |
|---|---|---|---|---|
| 01 | **Tenancy core** (F-TEN) | Done | none | S1 partners table and `partner_id`, S2 request-scoped context, S3 row-level security, S4 standing isolation suite. All `done`. |
| 02 | **Consoles, roles and support sessions** (F-RBAC, F-CON, F-ONB) | In progress | 01 | S1 role and membership tables with a permission module (`doing`: memberships, platform admin flag, staff sign-in and `/console` landing done in ADR 028; permission module todo); S2 Partner console shell, move `/admin` into it; S3 Platform console and platform settings; S4 Partner application and approval `done` (ADR 030); S5 support sessions and platform audit log. |
| 03 | **Marketplace front** (F-LST, F-USE, F-FEAT) | In progress | 01, 02 | S1 listing model and editor `done` for text, rates and photos (ADR 033, 034), menu or catalogue items `todo`; S2 Listing pages `done` (`/stays/<slug>`, `/local/<slug>`), category pages `todo`; S3 Partner sites at paths, resolution, domains; S4 click-to-chat `done`, other Usage meters `todo` (see 13); S5 Usage dashboards; S6 goldentideretreat.com domain (`blocked: O-4`); S7 Featured slots; S8 Trip plan. |
| 04 | **Languages, brand and guides** (F-I18N, F-BRAND, F-GDE) | In progress | 03 | S1 and S2 Marathi and Hindi on guest pages `done` (ADR 036), wording to be checked by the owner; S3 translatable content and guest language; S4 brand identity and theme (`blocked: O-6`); S5 guides: first four `done` (ADR 041); places of interest and public listings `todo`. |
| 05 | **Partner PWA with offline queue** (F-PWA) | Deferred (ADR 031) | 02 | S1 installable PWA; S2 offline read cache for the day view; S3 idempotent action endpoint; S4 client queue, replay and "Needs attention". |
| 06 | **Partner money** (F-PACC, F-TAX, F-UPI, F-WA) | In progress | 02, 03 | S1 payment account settings; S2 tax profiles: pricing `done` (ADR 032), receipt wording `blocked: O-1`; S3 UPI deposit flow; S4 message metering and allowance; S5 per-language utility templates from the platform number (`blocked: O-2, O-3`); S6 owner's turnover tracker. |
| 07 | **Partner photo uploads** (F-MEDIA) | In progress | none | S1 storage interface and image pipeline `done`; S2 media table dropped (ADR 034); S3 room photos screen `todo`; S4 Listing photos `done`, Partner site photos wait for plan 09. |
| 08 | **Site performance** | Ready, in progress | none | S1 baseline and budgets `todo`; S2 self-hosted fonts `done`; S3 cheaper hero `doing`; S4 cached public reads `doing`; S5 static or ISR public pages; S6 JS diet; S7 static-route regression guard; S8 region `done` (functions and database in Mumbai), photo CDN `todo`. |
| 09 | **Partner site builder** (low-code) | Deferred (ADR 031) | 01, 02, 07, 08 S5 | S1 block model and registry (pure); S2 tables, repo, seed from `site.ts`; S3 render public pages from published blocks; S4 console editor with preview, publish, rollback; S5 media picker; S6 guardrails (sanitising, quotas, audit); S7 spike: drag-and-drop editor. |
| 10 | **Price visibility controls** (ADR 021) | Draft | S1 to S2 none; S3 needs 02 | S1 `display` settings group and pure helper; S2 honour it on the public site; S3 console toggles; S4 close leaks (structured data, OG text, public API). |
| 11 | **Onboard Partners #2 and #3** | In progress | S1 none; later need 01, 02, 03 | S1 listings layer and landing page `done`; S1b owner on/off switch `done`; S2 real details and photos `blocked: owner`; S3 move onto the tenancy core `done` (`listings` has row-level security and is in the isolation suite; new Partners come from approval, not migrations); S4 listing editor: text and rates `done` (ADR 033), photos `done` (ADR 034), pause and Usage `todo`; S5 online booking for Dada's house. |
| 12 | **Platform MCP server** (F-MCP, ADR 023) | S1 done, rest deferred (ADR 031) | 01, 02, 03 S1 | S1 owner skill and script `done` (`partner-listing`); S2 MCP skeleton with OAuth, `list_partners`, `set_partner_status`; S3 Partner read tools; S4 Partner write tools with confirm and audit; S5 "Connect your AI" docs and page; S6 connection management and kill switch. |
| 13 | **WhatsApp and call tap tracking** (F-ENQ) | In progress | S1 to S2 none; S3 to S4 need 02 | S1 `usage_events` and `/go/wa`, `/go/call` redirects `done`; S2 `listing_view` events and daily roll-up `done`; S3 Partner activity page `done`; S4 Owner view and CSV export; S5 mark an enquiry "became a booking". |
| 14 | **Flow diagrams** (F-FLOW) | Draft; journeys for built features `done` | none | Journeys of what is built are in [user-journeys.md](user-journeys.md) (ADR 040), so S2 to S4 only add detail if it is missed. S1 `docs/flows/` skeleton, conventions, mermaid parse check, pilot sign-in flow; S2 to S4 flows for what is built, per persona; S5 planned flows written with each plan; S6 persona capability maps. |
| 15 | **Journey analytics** (F-JNY, ADR 025) | Draft | S1 to S3 none; S5 needs 02 | S1 step catalog, `journey_events`, `track()`, `POST /api/track`; S2 server-side steps; S3 browser beacon; S4 daily roll-up, 90-day retention, Owner funnel page; S5 Partner funnel; S6 optional forwarder to a hosted tool. |
| 16 | **WhatsApp agent** (F-WAA, ADR 037) | Ready for S1 to S4; S5 to S7 wait | S1 to S4 01; S7 needs 06 S4 | S1 receive messages: webhook with signature check, no duplicates, saved chats `done`; S2 monthly allowance: count, remind at 950, stop at 1,000 `done`; S3 staff chat screen in `/admin`, with Telegram alerts `todo`; S4 agent drafts that staff approve `todo`; S5 automatic replies on availability and price `todo`, starts when the drafts prove reliable; S6 other services from published Listings `blocked: O-19`; S7 Partners' own numbers `blocked: O-20`. [Details](#plan-16-whatsapp-agent). |
| 17 | **Travel agent bookings** (F-AGT, ADR 038) | S1 in progress; S2 to S4 Draft | S1 O-21; S2 to S4 need the first agent bookings | S1 sell by hand: call list, rate card, first calls `doing`; S2 agent code on a booking in `/admin` `todo`; S3 what each agent is owed, and mark it paid `todo`; S4 a booking link per agent `todo`. [Details](#plan-17-travel-agent-bookings). |
| 18 | **Room sync with travel portals** (F-CHN, ADR 042) | S1 to S7 Ready; S8 waits for the owner; S9 to S12 blocked | 01 | S1 room calendar in the database `todo`; S2 reading and comparing calendar files `todo`; S3 server functions, portal rooms sold last `todo`; S4 calendar page `todo`; S5 our links and the 15-minute sync `todo`; S6 connect screens `todo`; S7 alerts and the platform's sync page `todo`; S8 go live `blocked: O-23`; S9 to S12 channel manager for MakeMyTrip and Goibibo `blocked: O-24`. [Details](#plan-18-room-sync). |

### Plan 16: WhatsApp agent
Guests message one Discover Tarkarli number and get answers based on live availability. The decisions and reasons are in ADR 037.

- **S1 Receive** (built). `POST /api/webhooks/whatsapp` checks Meta's signature, saves the message and ignores repeats by message id. Chats and messages are Partner-owned tables with `partner_id`, in the isolation suite. Replies must not depend on one host's background feature.
- **S2 Allowance** (built; nothing sends until S3). Counts delivered replies per number and calendar month from Meta's status updates, including staff replies. The limit (1,000), the reminder (950) and the share kept for Golden Tide are settings. From 950 the number sends only short handovers; at 1,000 it stops. Reminders go by Telegram or email. Automatic booking messages moved off this number: SMS for guests, Telegram for staff.
- **S3 Staff chat.** The number does not work in the WhatsApp phone app, so staff read and answer in `/admin`, phone first. A guest who asks for a person, or a question the agent may not answer, raises a Telegram alert. When staff reply, the agent stays quiet in that chat.
- **S4 Drafts.** Claude Haiku behind an interface, with a fake for tests. Tools only read: free rooms, quote, property details, booking link (`/book?checkIn=…&checkOut=…`), hand over to staff. The model never states a price or a free room that a tool did not return, and never creates a booking. A set of sample chats in English, Hindi and Marathi checks it. No database transaction stays open while waiting for the model.
- **S5 Automatic replies** for availability and price. Everything else still goes to staff.
- **S6 Other services.** When a guest asks, share matching published Listings and their contact link. The guest makes contact; the guest's number is not passed on. No bookings and no commission. When several stays match, list them all and say that Golden Tide is run by the Owner.
- **S7 Partners' own numbers.** Each Partner connects its own WhatsApp Business account and pays Meta directly. Until then its buttons open its own WhatsApp, as today.

The privacy policy covers saved chats since S1. **Before S4 reads a real guest's message:** name the AI provider there too.

**Open questions, with the default used if nobody answers:** the share of the 1,000 kept for Golden Tide (700); how long chats are kept (90 days, built in S1); who sees chats on the shared number (Golden Tide staff and platform admins); whether cabs are a Rental or their own Partner type (Rental).

### Plan 17: Travel agent bookings
Travel agents in Mumbai, Pune and nearby cities already sell Tarkarli trips and need rooms for them. Golden Tide pays an agent a commission on completed stays; the Platform takes no part of it. The decision and reasons are in ADR 038.

- **S1 By hand** (`doing`, no code). A call list of 40 agents, each with a code (`AG01` onwards), a call script and a rate card are ready. The owner calls first and emails the rate card only to agents who ask for it, then follows up once. Staff enter agent bookings themselves and write the agent's code in the staff notes.
  A public page, `/travel-agents`, explains how to book and sends agents to the owner for the rate card (built 2026-12-30).
- **S2 Agent on a booking.** An agents table with `partner_id`, in the isolation suite, and an optional agent on a booking in `/admin`, with a filter. The rate is a setting, copied to the booking when it is made, like a price snapshot.
- **S3 What each agent is owed.** A list per agent of completed stays, the amount due and a "paid" mark with a date. A cancelled stay or a no-show owes nothing unless the owner decides otherwise.
- **S4 Agent links.** `/book?agent=<code>` records the agent on the booking. The guest pays the normal price.

**Start S2 when** agents have brought 5 completed stays, or tracking them by hand causes a mistake. Until then the call list is enough.

**Open questions, with the default used if nobody answers:** whether commission is on the room amount only (yes, not meals or tax); whether agents see net rates (no, the public price less commission); whether other Partners can use it (yes, each with its own agents and rates).

**Where the working files are.** Agent names, phone numbers, rates and the sales plan stay in the owner's private documents, because this repository is public. Never copy them here.

### Plan 18: Room sync
Any stay on the Platform keeps a room calendar in `/console`. Free calendar links keep it in step with Airbnb, Booking.com and Agoda. MakeMyTrip and Goibibo follow through a paid channel manager, once a vendor confirms it in writing. The decision and reasons are in ADR 042.

**The full plan is in [plans/18-room-sync.md](plans/18-room-sync.md)**, with tested code to copy in [plans/18-room-sync-code.md](plans/18-room-sync-code.md). Slice states are kept only in the table above. S1 to S4 also give staff a way to block dates for a phone or agent booking.

### Rules for every slice
- **Isolation is a regression group.** All `TC-TEN-*` cases stay green. A slice that adds a Partner-owned table adds it to the isolation suite in the same change, or the meta-test fails.
- **Golden Tide must keep working.** It is the canary; the existing tests are the guard.
- **Mobile first.** Console screens checked at 375 px with 44 px touch targets.
- **Metering hook.** An action that is a Usage meter records a Usage event in the same change.
- **Tests first.** Write the slice's `TC-` rows into [manual-test-plan.md](manual-test-plan.md), then build red to green. Use `*.int.test.ts` for anything only Postgres can prove.
- **Docs in the same change**, plus the glossary or an ADR when the model changes.
- **Stop and report instead of guessing** when a slice needs an undecided decision, a secret, an account or DNS (owner's job), breaks an earlier test with no obvious fix, or would edit an applied migration. Mark it `blocked: <reason>` and add the question to the plan.
- One PR per slice, branch `feat/plan-NN-sM-<slug>`; the owner merges.

## Other planned work
Each was a full design doc; recover it from git (see top) before starting. Check the focus section above first: most of these are deferred.

| Item | Idea | Depends on |
|---|---|---|
| **Refunds and GST invoice PDF** | Razorpay refund API on cancel; `InvoiceProvider`, numbering series, SAC codes. | admin (done) |
| **Phone OTP sign-in** (F-OTP) | India phone OTP next to Google. Parked: wanted only if free, and SMS in India is not (ADR 029). | a free channel |
| **À la carte ordering and room bill** (F-ALC, F-FOLIO) | In-stay ordering, one room bill, self checkout; shared by the produce shop. | admin |
| **Room types and channel sync** (F-RTYPE) | Types for guests are built (`rooms.room_type`, set in `/admin/rooms`). Next: assign the physical room inside the transaction, so two guests after the last rooms of a type never need a retry. Channel sync is now [plan 18](#plan-18-room-sync). | tenancy |
| **Third-party activities** (F-ACT) | Operators list parasailing, scuba, kayaking and so on as configurable offers; guests add them to a stay; operator owns price, slots, waiver. A type is data, not code. | tenancy, flags |
| **Feature flags** | Module registry, `isFeatureOn()`, tenant `/admin/features`, platform console. | tenancy, admin |
| **Guided walkthroughs and AI assistant** (F-TOUR, F-ASSIST) | Skippable guest and admin tours; assistant for FAQ, availability, quote, booking lookup, owner handoff, per-tenant token budget. Both are flag modules. The WhatsApp assistant is plan 16. | flags, tenancy |
| **Web check-in, guest ID, guest register** (F-CHK, F-KYC) | Collect ETA, vehicles, allergies, GSTIN and ID before arrival without adding a booking step; upload first, DigiLocker later; register export and Form C. Never a reason to refuse a booking. Legal points need local confirmation. | admin, tenancy |
| **Konkan produce shop** (F-SHOP, F-SHIP) | Season-windowed catalogue (kokum, mango, jackfruit, cashew); v1 pickup at checkout or add to room bill; v2 split carry-now and ship-home. FSSAI and GST scope to confirm first. Deferred (ADR 031). | room bill |
| **Guest conveniences** (F-CHK and others) | Switchable per-Partner extras: QR room guide, requests, feedback and perks (never rewards for public reviews). Each `off`/`optional`/`required`, none adds a booking step. | tenancy |
| **SaaS billing and cost control** | Base subscription plus metered usage per tenant, plans as data, append-only `usage_events`, cost visible per tenant. The Platform is not merchant of record (ADR 018); day-one revenue is hand-sold Featured slots. | tenancy, plan 03 S4 |
| **Cells, onboarding wizard, platform console** | Tenant in under 15 minutes, domain and TLS steps, canary release order, tenant health view. Pays off once at least two real tenants exist. | tenancy, flags |
| **E2E visual checks** | Screenshot comparison per UI pack, on top of the built E2E suites. | UI packs |

## Technical debt
Known gaps in what is already built. Remove a row when it is fixed.

| Gap | Effect | Fix |
|---|---|---|
| `STAFF_EMAILS` is not set by `infra/gcp/main.tf` | The Google allow-list for staff does nothing on the live site | Invite staff from `/admin/team`, or add the variable |
| `npm run smoke` does not open a listing page | A broken page there is not caught by the check after a deploy | Add read-only checks |
| Two migrations are numbered 0019 | None; both are applied in file name order | Leave them ([development.md](development.md)) |

## Later / ideas
Separate addresses for Marathi and Hindi pages (`/mr/…`, `/hi/…`), so search engines can list them; needs a new decision on ADR 036. A mailbox on discovertarkarli.com (ADR 038), browser error tracking if it stays free (ADR 024), partner produce and activities offered to guests during their stay (see plan 16 S6 and the produce shop), seasonal and weekend rates, extra-guest charges, child policy, promo codes, email channel, UI packs.

## Selling before everything is done
- **First paying buyer, fastest:** deploy a second **silo** (separate project, database and env vars). It needs only `src/content/site.ts` and `src/content/brand.ts` edited. Fine for one pilot, not for a third.
- **Minimum sellable SaaS:** online booking for more than one Partner (plan 03 S3), the full console (plan 02), feature flags. Tours, assistant, billing and channel sync are upsells.
