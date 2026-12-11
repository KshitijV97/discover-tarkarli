# Decision log

Short ADRs — why things are the way they are. Add new entries at the bottom.

### 001 · Plain Postgres + postgres.js, not supabase-js (2026-11-04)
Portability requirement. All data access is SQL over `DATABASE_URL`; migrations are plain `.sql`. Moving hosts = changing one env var. Trade-off: no auto-generated types; we map rows by hand in repos.

### 002 · Double-booking prevented by a DB exclusion constraint (2026-11-04)
Application-level checks race under concurrency. `EXCLUDE USING gist (room_id WITH =, stay WITH &&)` makes overlap impossible from any code path. `stay`/`blocks_inventory` are denormalised onto `booking_rooms` by triggers.

### 003 · Money in paise, dates as strings (2026-11-04)
Avoid float rounding and timezone drift. GST rounded per line.

### 004 · Breakfast = morning after each night; lunch/dinner on nights' days (2026-11-04)
Owner's choice (standard hotel convention). Breakfast rows stored even when free for kitchen counts.

### 005 · Prices exclusive of GST; deposit on total incl. GST, rounded up to the rupee (2026-11-04)
Owner's choice. GST slabs and rates are settings.

### 006 · Price snapshots on every line (2026-11-04)
`booking_rooms`, `booking_meals`, `ala_carte_order_items` store price + GST rate, so setting changes never alter existing bookings and invoices can be regenerated exactly (and later pushed to an external invoicing system).

### 007 · Settings table with typed code defaults (2026-11-04)
Business rules editable at runtime; app works on an empty table; zod validates each group and falls back on error.

### 008 · Notifications via outbox + channel adapters (2026-11-04)
One `notify()` for all events; routing/recipients/templates in settings; channels activate by env credentials. Outbox gives a delivery log, dedupe and retries without a queue service. Sends happen inline after commit (serverless-safe); a cron retries failures. WhatsApp supports Meta-approved templates because business-initiated messages require them.

### 009 · PaymentProvider interface, Razorpay via REST (2026-11-04)
No SDK dependency. Browser callback and webhook both call idempotent `recordPayment()`; webhook is the source of truth. Late payments after hold expiry re-confirm if possible, else flag a conflict for manual refund.

### 010 · Pending holds instead of payment-before-booking (2026-11-04)
The room is reserved (15 min, extended when checkout starts) while the guest pays, so a guest never pays for a room someone else just took.

### 011 · Cron as plain authenticated HTTP endpoints (2026-11-04)
`vercel.json` schedules them today; any scheduler can call them with `Authorization: Bearer $CRON_SECRET`.

### 012 · Migrations run in the Vercel production build (2026-11-04)
The owner's network blocks Postgres ports, and Vercel's build machines can always reach the database. Production builds apply pending migrations first, and preview builds skip them. This stays portable: other hosts run `npm run db:migrate` in their release step.

### 013 · Pool size of at least 3 with a transaction pooler (2026-11-04)
With `max: 1`, postgres.js pipelines concurrent queries on one connection. Supavisor in transaction mode doesn't handle this, so pages hung in production. The code now enforces a minimum of 3 connections and a 10s connect timeout.

### 014 · Auth.js with JWT sessions, users in our Postgres (2026-11-04)
The owner chose Auth.js over Supabase Auth to keep the portability rule. Sign-in is optional for guests (fewer drop-offs). Staff roles come only from env allow-lists. Identities sit in their own table, so Google and future phone OTP can link to one user. There is no edge middleware (the DB driver runs on Node only); pages gate themselves with `requireUser`/`requireStaff`.

### 015 · Animated redesign on framer-motion + Embla, original components (2026-11-04)
Effects inspired by modern animated UI kits, written from scratch in `components/fx` and driven by theme tokens. Simple effects (marquee, aurora, shimmer) are CSS-only. All motion respects `prefers-reduced-motion`. Placeholder Unsplash photos are kept in one content file.

### 016 · Direct-to-main fast mode (2026-11-04)
The owner chose speed over review gates: commit and push to `main`, plain-English messages, no PRs, approvals, tags or releases. Vercel deploys each push to production. Trade-off accepted by the owner: a bad push goes live, and rollback is by promoting a previous deployment or reverting a commit. Replaces the release process (PRs and tags) for new work; that process stays in `docs/release-process.md` for reference.

### 017 · Integration tests on real Postgres, schema per file, embedded Postgres locally (2026-11-13)
The database invariants (exclusion constraint, triggers, idempotent payments) can only be proven against real Postgres, so P1 tests run against Postgres 16, not mocks or PGlite. Each test file creates its own schema, applies every migration and drops it afterwards, so files run in parallel. CI uses a Postgres service container via `TEST_DATABASE_URL`. Locally, where Docker isn't installed, `embedded-postgres` (a dev dependency) starts a throwaway Postgres 16 on port 54330. Rejected: Docker-only (not installed on the owner's machine), PGlite (not the same engine as production). The harness never reads `DATABASE_URL` and refuses non-local hosts, so a test can't touch a real database.

### 018 · Partner is the merchant of record; the Platform stays ready to become a marketplace (2026-11-24)
The Owner wants to start without GST registration and its filings. So each Partner collects payment from its own guests, and its name is on the receipt. The Platform earns from Featured placement and, later, from Usage-based charges, which it bills to Partners directly. Rejected for now: a marketplace checkout with Razorpay Route, where the guest pays the Platform once and it splits the money to Partners. That model gives guaranteed commission and multi-partner baskets, but it makes the Platform an e-commerce operator under GST (compulsory registration, TCS, and Section 9(5) liability for unregistered stays). To keep the pivot cheap, payment code goes through a per-Partner payment account, and every booking line records which Partner it belongs to, never just "the site". Usage is metered from day one. Tax facts to be confirmed with a CA.

### 019 · Stays are booked on the Partner site, not in a Platform checkout (2026-11-24)
Under GST Section 9(5), when accommodation is booked through an online platform and the homestay isn't GST-registered, the platform itself may owe the GST and must register. Many Tarkarli homestays aren't registered. So a Stay's listing on discovertarkarli.com hands the traveller to that Partner's own branded Partner site, where the Partner is shown as the seller and paid directly. The Platform acts as their software provider. Rejected: an in-Platform checkout, which would most likely make the Platform an e-commerce operator. Also rejected: online booking only for GST-registered stays, which is the fallback if a CA rejects this framing. Cost: no cross-partner basket while this holds. Must be confirmed by a CA before go-live.

### 020 · Changes go through a pull request (2026-11-24)
Replaces 016. Every change is made on a branch from `main` and opened as a pull request. Nothing is pushed to `main` directly. The owner merges, and the merge deploys production. Pushing a branch gets a Vercel preview, and CI runs on the PR before anything goes live. One plan slice is one PR, and agents open PRs but never merge them. Why: the marketplace plans are meant to be built by agents running without supervision, and every push to `main` deploys production. A PR gives a review point and a green CI run before real guests and partners see a change. Kept from 016: plain-English commit messages, no AI attribution trailers, and no tags or releases required.

### 021 · Display choices are Partner settings, not code changes (2026-11-30)
Whether prices are shown on a Partner's public site (room rates, menu prices) is a typed option in `settings`, editable by the Partner admin from the console, and defaults to shown. The Owner first asked for Golden Tide's room prices to be removed. Deleting them in code would have forced that choice on every future Partner and made each such request a developer task. The option hides prices only while browsing: the quote and checkout always show real amounts, so a guest never pays an unseen price, and hidden prices are also removed from page source and public APIs. Rejected: hardcoding per Partner (doesn't scale to a marketplace), a general feature-flag system (more machinery than a short fixed list of typed options needs), and hiding prices in the quote too (a trust and consumer-protection risk). The same pattern applies to later display options: add a typed field with a default, then a console toggle. Plan: [10](roadmap.md).

### 022 · Second and third Partners start as a lightweight listings layer, before the tenancy core (2026-11-30)
Dada Vengurlekar's Beach House (4 non-AC rooms, rustic tiled family house on the beach) and Hotel Vedansh (almost no details or photos yet) must appear on discovertarkarli.com now, next to Golden Tide Retreat. The full tenancy core (plan 01: `partner_id` on every table, row-level security, request-scoped context) is the right foundation but takes several PRs, and neither new Partner needs online booking yet. So the first slice of plan 03 ships on its own: `partners` and `listings` tables (plan 01 S1 and plan 03 S1 shapes), the three Partners seeded by migration, a landing page that lists published stays, and `/stays/<slug>` pages with click-to-chat WhatsApp and call buttons. Golden Tide keeps its current booking tables and flow unchanged and links from its listing to `/book` and its own rich page at `/stays/golden-tide-retreat`. The two new Partners are enquiry-only, which is also what ADR 019 prescribes until a Partner has its own Partner site. Rejected: waiting for full tenancy (no visible progress for weeks), and hardcoding the Partners in `site.ts` (it would have to be unpicked when listings land). Cost accepted: no `partner_id` on `rooms`, `bookings` and the other tables yet, no row-level security, no console to edit listings (edits are migrations until plan 02 and plan 03 S1 land), and no Usage metering on enquiry clicks (plan 03 S4). Contact numbers sit in the migration because they are public on the site anyway. Plan: [11](roadmap.md).

### 023 · The owner's on/off switch is `partners.status`; the MCP server is a later plan (2026-11-30)
The owner wants to list or hide a Partner completely, from the UI or by a database query, and later from Claude. `partners.status` (`active` / `suspended`, from plan 01) already decides what is public, so the switch is that column: no new flag to keep in sync. The public queries only return `active` Partners, and Golden Tide's own page checks it too. Three ways to flip it, all recorded in `admin_audit_log` except raw SQL: the admin page `/admin/partners`, the script `npm run partner:status`, and a SQL update. For the MCP request: an MCP server that real Partners connect to from Claude, ChatGPT or Gemini needs sign-in per Partner, scoped tools and abuse limits, and depends on tenancy and roles (plans 01, 02). That is planned as [plan 12](roadmap.md). Until then the owner's own Claude Code gets the same power through a project skill (`.claude/skills/partner-listing`) that wraps the script, with production changes handed over as a Runbook. Rejected: a half-built public MCP endpoint now (an unauthenticated or weakly scoped write endpoint on a public repo is a risk with no Partner yet needing it), and deleting rows to hide a Partner (not reversible, loses history).

**Addendum (2026-11-30):** a Partner can pause its own listing. This is a separate state, `listings.status = 'paused'`, controlled by the Partner. The Owner's `partners.status = 'suspended'` always wins and a Partner cannot lift it. Public means Partner `active` and listing `published`. Built with the Partner console (plan 02) and the MCP tools (plan 12).

### 024 · Frontend error tracking: deferred, and it must cost nothing (2026-11-30, proposed)
Browser JavaScript errors (booking flow, Razorpay checkout, `/go/` links on guests' phones) are invisible today: Vercel logs only show server errors. We do not need a tool yet, so nothing is added now. When it is picked up, the constraints are:
- **Free only.** No paid plan. Self-hosting a server just for this is also a cost (hosting and upkeep), so it is out unless it fits on infrastructure we already run.
- **Portable.** Use the standard Sentry SDK (`@sentry/nextjs`) behind a DSN env var. GlitchTip and Sentry both accept it, so switching backend is a config change. With no DSN set it does nothing, like the payment and notification channels.
- **Privacy.** Errors only: no session replay, no IPs, no form values, and booking-token URLs scrubbed. The repo is public and plan 13 promises visitors that nothing personal is stored.
- **Not analytics.** Tap and view counts stay in our own tables (plan 13). OpenObserve (logs, metrics, traces) is not needed at this size and is revisited only if server logs outgrow Vercel's.
Options to compare when this is picked up (check current free-tier limits at that time): a free hosted GlitchTip or Sentry plan, or a tiny first-party `/api/client-error` endpoint writing to a table with a rate limit. Rejected for now: any paid tier, and adding the SDK before there is real traffic to learn from.

### 025 · Journey analytics: first-party events in our own database, behind one function (2026-11-30, proposed)
The Owner wants to see where visitors drop off in each journey (browse, booking, manage), at the lowest possible cost. The decision is to record journey steps in our own Postgres (`journey_events`, plan 13's pattern) through a single `track(journey, step)` function, with a random per-tab visitor id in `sessionStorage` and no cookies, and to read funnels with SQL and an Owner page. Server-side steps (booking created, deposit paid) are written by the services; browser steps use `sendBeacon`. Why: it costs nothing, keeps visitor data in our database (portability and the DPDP-minded promise made in plan 13), needs no consent banner if the CA agrees, and fits the repo's rule of putting new integrations behind an interface. The funnel logic is also easy to unit and integration test. Rejected: Google Analytics (consent banner, data leaves our control, conflicts with plan 13's promise); self-hosted Plausible or Umami (needs a server, so not free); a hosted tool as the first step (PostHog's free tier is the likely later choice if session replay or heatmaps are wanted, but its cookies, consent and data location need a CA's view). Cost accepted: we write the funnel queries and one admin page ourselves, counts are best effort (blocked scripts, sleeping phones, switched devices look like drops), and the visitor id is per tab, so a visitor who returns later is a new visit. Not linked to bookings or guests, on purpose. Open: the CA's opinion on the random per-tab id. Plan: 15 in [roadmap.md](roadmap.md).

### 026 · One roadmap, one rules file, three test commands (2026-12-07)
The repo had about 5,000 lines of docs in 60 files, most of them for features that do not exist yet, with rules repeated in `CLAUDE.md`, `AGENTS.md` and a `docs/context/` pack, plus ten test scripts and a feature-matrix report nobody ran. Decision: `AGENTS.md` is the only home for rules, invariants and commands (`CLAUDE.md` imports it); `docs/roadmap.md` is the only planning doc and holds every plan's slices and status; owner-only tasks are in `docs/owner-checklist.md`; docs describe built behaviour only. Test tooling is `npm test`, `npm run test:integration` and `npm run smoke -- <url>`; the `[smoke]`/`[sanity]` tag filters, background runner, status and matrix reports were removed. Cost accepted: the detailed PRDs, designs and legal notes for unbuilt features are now only in git history (`git show b9021ab:docs/plans/<file>`), and must be recovered and refined before that work starts. Handoff state and history are no longer kept in the repo: `git log` and the roadmap are the record.

### 027 · E2E suites on a throwaway database, sign-in by minted session cookie, sanity gates merges (2026-12-11)
The owner wants rugged features: every feature tested by unit and integration tests, plus an E2E sanity suite and a full regression suite, with unit tests and E2E sanity required to merge. Decision: Playwright, one set of specs in `e2e/`, the sanity suite selected by the `@sanity` tag. Each run builds the app and serves it on a fresh `golden_tide_e2e` database with every payment and messaging credential blanked, so a run can never charge or message anyone. Staff and admin journeys sign in by minting the Auth.js JWT session cookie with the E2E-only secret, because Google sign-in is not set up and a real OAuth round trip in CI would be slow and flaky. Rejected: a test-only sign-in route or provider in the app (a backdoor that could ship to production by mistake), running E2E against a Vercel preview (shares no throwaway database and needs secrets in CI), and Cypress (slower in CI, weaker multi-tab and API support). Cost accepted: the real Google sign-in round trip stays a manual check (`TC-AUTH-*`); each E2E job builds the app (about a minute); tests share one database, so they run on one worker and each uses its own dates. The first full run found a production bug: saving settings, theme or notification settings, and resending a notification, crashed with "No Partner scope" because `writeAudit` was not scoped (fixed in the same change, `TC-AUD-01`, `TC-E2E-26`).

