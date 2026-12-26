# AGENTS.md

The single entry point for any AI coding agent or new contributor (Claude Code, Codex, OpenCode, Z.ai GLM, Gemini CLI, Cursor and others). `CLAUDE.md` imports this file. Rules, invariants and commands live **here and nowhere else**; everything else is linked.

## Read first
1. This file. Before changing code, also the [documentation manifest](docs/MANIFEST.md), which names the docs for each source file.
2. [docs/vision.md](docs/vision.md) (where the product is going) and [docs/roadmap.md](docs/roadmap.md) (what is built, in flight and planned).
3. [docs/README.md](docs/README.md): the index of technical docs (architecture, booking rules, data model, payments, auth, admin, deployment, decisions). [GLOSSARY.md](GLOSSARY.md) defines the vocabulary (Partner, Listing, Partner site, Usage).

## What this project is
**Discover Tarkarli** (discovertarkarli.com): a destination platform for booking stays, food and experiences on the Tarkarli / Malvan coast, with local businesses as Partners (tenants). Today the code runs one property, **Golden Tide Retreat** (6-room beachfront homestay with a restaurant), which is Partner #1, plus a lightweight listings layer for Partners #2 and #3. Guests book rooms, plan meals and pay a deposit online. Staff get Telegram and SMS updates. The codebase is **copyright Kshitij Vengurlekar, under a restricted licence** ([LICENSE](LICENSE)); do not copy, publish or redistribute code outside the owner's direction. **The repo is public.**

Stack: Next.js 14 App Router · TypeScript (strict) · Tailwind · PostgreSQL via `postgres.js` · Razorpay · Auth.js · Vitest. Hosted on Google Cloud Run + Supabase in Mumbai behind Cloudflare (`infra/`, ADR 035), with Vercel kept as the way back until stage 5 of the move, but **portability is a hard requirement**: no supabase-js, no Vercel-only APIs, no vendor lock-in. It must run on any Node host with any Postgres. Indian context throughout: INR, GST, IST, WhatsApp and SMS (DLT rules), UPI via Razorpay.

## Commands
```bash
npm run dev                # http://localhost:3000
npm run typecheck          # tsc --noEmit
npm run lint
npm run build
npm run db:up              # local Postgres 16 in Docker (port 54329, postgres://postgres:postgres@localhost:54329/golden_tide)
npm run db:migrate         # apply db/migrations/*.sql to $DATABASE_URL
npm run db:seed            # idempotent sample data + default settings
npm test                   # unit tests (src/**/*.test.ts)
npm run test:integration   # real Postgres 16 (*.int.test.ts); no Docker needed
npm run e2e:sanity         # Playwright sanity journeys (@sanity) on a fresh DB; required to merge
npm run e2e                # full E2E regression suite
./scripts/verify-docs.sh   # docs: paths, links, diagrams, open questions, docs left behind by a code change
npm run smoke -- <url>     # read-only HTTP check of a running site, safe on production
npm run auth:invite -- --email <e> --partner <slug> --role owner|staff   # or --platform-admin; prints a one-time setup link
```
Before committing: `npm run typecheck && npm run lint && npm test`. The pre-push hook (`.githooks/pre-push`) runs the same, and CI re-checks every push. **Merging needs green "Unit tests and build" and "E2E sanity" checks** (branch protection); integration and E2E regression also run on every PR. Copy `.env.example` to `.env.local`; without payment or channel credentials, bookings confirm instantly and notifications are logged as `skipped`. See [docs/testing.md](docs/testing.md).

## Documentation & Context Protocol
For every agent and every tool. It keeps the docs true without anyone having to ask.

1. **Before changing code**, read [docs/MANIFEST.md](docs/MANIFEST.md). Its coverage matrix names the docs that describe the files you are about to change: read those first.
2. **After changing code**, check the matrix again. If a file you changed is governed by a doc and the behaviour, schema, settings or steps changed, update that doc in the same pull request. If you add, move or delete a governed file or a doc, update the matrix too.
3. **Never delete or rewrite human context** to make a doc fit. Extend it. If a doc and the code disagree and the right answer is not clear, add it to "Open mismatches" in the manifest and tell the owner.
4. **Never guess** a missing fact. Write `[NEEDS HUMAN INPUT: <specific question>]` where it belongs.
5. **Before finishing any task**, run `./scripts/verify-docs.sh`. Fix every error. For each warning, update the doc or say in the pull request why it needs no change.

## Working rules
- **Ask few, decide the rest.** Ask only the 3 to 4 questions that change the design, as multiple choice with a recommended default. Take sensible defaults for everything else and record them. Act on clear requests.
- **Never work around credentials or sandboxes.** If a secret, connection string or network route is wrong or blocked, stop and ask the owner for the exact value or command. Do not probe, derive or disable anything to get past it. Name the value needed and where to find it.
- **Secrets never enter git, logs, chat or PR text.** They are not in git: `.env.local` and `.env.production.local` are local only, production values live in Google Secret Manager (and in Vercel until stage 5 of the move). If the machine or tool changes, the owner copies them securely.
- **Changes go through a pull request** (ADR 020). Branch from an up-to-date `main`, commit, push the branch, open a PR. Never push to `main`. A pushed branch gets a Vercel preview; the owner merges, and merging deploys production. One plan slice is one PR. Agents never merge. No tags or releases.
- **Commits:** plain-English messages. **No `Co-Authored-By` or other AI attribution trailers**, in commits or PR bodies.
- **Production deploys apply migrations first** (`vercel-build` on Vercel, the `migrate` job on Google Cloud). Previews never touch the production database. Do not run migrations against production from a laptop unless the owner asks.
- **Ask first** before messages to guests or staff, before changing live prices or policy copy, and before deleting or overwriting anything you have not looked at.
- **Owner-only facts are not invented**: pet policy, dish list, prices and business details come from the owner ([docs/owner-checklist.md](docs/owner-checklist.md)).
- **Don't commit personal media.** `photos/` and env files are gitignored; check `git status` before committing.
- **Every feature ships with its tests**: unit tests for the pure logic, integration tests for anything touching the database, and an E2E test for each user-visible journey (`@sanity` if a break would stop guests booking or staff working). See [docs/testing.md](docs/testing.md).
- **Update the docs in the same change** whenever behaviour, schema, settings, env vars or endpoints change, and update [docs/roadmap.md](docs/roadmap.md) when a plan slice or feature changes state. Add an ADR to [docs/decisions.md](docs/decisions.md) when choosing between real alternatives.
- **Report outcomes faithfully.** Lead with the outcome. If a check failed or was not run, say so. Do not claim a deploy, test or browser check that did not happen.

## Invariants: do not break these
- **No double-booking** is enforced by the `booking_rooms_no_overlap` exclusion constraint. `stay` and `blocks_inventory` are maintained by triggers; never set them by hand. Postgres error `23P01` maps to HTTP 409.
- **Money is integer paise in code** and `numeric(12,2)` rupees in the DB. Use `rupeesToPaise` / `paiseToRupeesString`; display with `formatINR`.
- **Dates are `YYYY-MM-DD` strings** (`ISODate`). Use `lib/dates.ts`. Wall-clock times go through `zonedTimeToUtc` with `settings.property.timezone`.
- **The server recomputes every price.** Never trust client totals.
- **Price snapshots** on booking lines are fixed at creation. Edits keep existing prices.
- **Payments are idempotent.** `recordPayment()` is called by the browser callback and the webhook. Keep it safe to repeat.
- **`notify()` never throws** and runs after the DB commit. Pass a `dedupeKey` for anything that may fire twice.
- **Build for many Partners.** New tables include `partner_id` and go into the isolation suite (`src/test/integration/isolation.int.test.ts`, or its meta-test fails). New features must not assume a single property.
- **Pass JSON to SQL with `sql.json(value)`**, never `${JSON.stringify(value)}::jsonb`: postgres.js encodes it twice, the row becomes a JSON string, and readers silently fall back to defaults.
- **Business values belong in `settings`** (zod field with a default in `lib/settings.ts`). Secrets belong in env.
- **Motion respects reduced motion**: use `components/fx` primitives, not ad-hoc animation libraries.
- **Styling uses theme tokens only** (`bg-primary`, `text-muted`, `rounded-card`, …) from `src/theme/theme.config.ts`. No raw hex or Tailwind palette colours in components. Mobile first, touch targets at least 44px.
- **Pure core, thin shell.** `lib/booking`, `lib/dates.ts`, `lib/money.ts`, `lib/settings.ts`, `lib/notifications/{types,config,templates,plan,context}.ts` and `lib/admin/settings-form.ts` do no I/O and are unit-tested. `lib/server/*` has all DB access and side effects (`import "server-only"`).
- **Every external integration sits behind an interface** with a fake for tests (extension points in [docs/architecture.md](docs/architecture.md)).
- **Migrations are append-only.** Never edit an applied `db/migrations/NNNN_*.sql`; add a file.
- **Route handlers are thin**: zod parse (`lib/booking/schemas.ts`), call a service, return errors through `errorResponse()` (`lib/server/http.ts`).
- Server components load data; client components (`"use client"`) handle interaction. Path alias `@/` = `src/`.

Domain rules (stays, meals, cutoff, GST, deposit, status flow): [docs/booking-rules.md](docs/booking-rules.md). Why things are this way: [docs/decisions.md](docs/decisions.md). Layers and module map: [docs/architecture.md](docs/architecture.md).
