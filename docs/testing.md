# Testing

Every feature is proved at three levels, and two of them gate every merge.

| Layer | Command | What it proves | Speed | Gate |
|---|---|---|---|---|
| **Unit** | `npm test` | Pure rules: pricing, GST, cutoff, occupancy, notification routing, settings schema, roles (`src/**/*.test.ts`) | seconds | **Required to merge** (CI "Unit tests and build"), and the pre-push hook |
| **Integration** | `npm run test:integration` | What only Postgres can prove: no double-booking (`23P01` to 409), triggers, idempotent payments, settings round-trip, price snapshots, cron jobs, Partner isolation (`*.int.test.ts`) | under a minute | CI "Integration tests" on every PR |
| **E2E sanity** | `npm run e2e:sanity` | The journeys that must never break, in a real browser on a built app: home, guest booking (desktop and phone), admin closed to visitors, admin and staff sign-in and roles, Partner pages (tests tagged `@sanity`) | about 2 min with the build | **Required to merge** (CI "E2E sanity") |
| **E2E regression** | `npm run e2e` | Every browser journey: sanity plus booking rules and races, server-side pricing, meals, the admin desk (check-in/out, cancel, desk payment, notes, settings, room prices, audit), Partner listing on/off, tap tracking, cron and 404s (`e2e/*.spec.ts`) | about 3 min | CI "E2E regression" on every PR; run before a release |
| Smoke | `npm run smoke -- <url>` | A deployed site is alive. Read-only, no browser, safe on production | seconds | CI against the built app; run after a deploy |

Before committing: `npm run typecheck && npm run lint && npm test`. The pre-push hook (`.githooks/pre-push`) runs the same three, and CI re-checks every push. A failing test is fixed or reverted, never skipped.

## The rule for every feature
A pull request that adds or changes a feature adds, in the same change:
1. **Unit tests** for its pure logic (red first, then green).
2. **Integration tests** for anything that touches the database, a transaction, a trigger or Partner isolation.
3. **An E2E test** for each user-visible journey it adds or changes, in the matching `e2e/*.spec.ts`. Tag it `@sanity` only if a break would stop guests booking or staff working; keep the sanity suite small (about 2 minutes).
4. Its `TC-` rows in [manual-test-plan.md](manual-test-plan.md).

## Case ids
Every feature has an id such as `F-BKG`. Every test case has `TC-<FEATURE>-<NN>` (for example `TC-BKG-03`). The same id appears in the manual plan ([manual-test-plan.md](manual-test-plan.md)) and in the automated test title, so a case can be found from either side:
```ts
it("TC-PRC-01 Sea Breeze, 2 nights, 2 guests = ₹13,650 incl. GST", …)
```
Older unit and integration test titles carry `[smoke]` or `[sanity]` tags; no command filters on them, so new unit and integration tests do not need them. In E2E specs the `@sanity` tag is live: it selects the sanity suite.

## Integration tests
- `vitest.integration.config.ts` includes only `src/**/*.int.test.ts`, so `npm test` never runs them and stays fast.
- Each file creates its own schema `test_<random>`, applies `db/migrations/*.sql`, runs, and drops it. Files run in parallel without touching each other or your dev data.
- Without `TEST_DATABASE_URL`, the suite starts a throwaway Postgres 16 with `embedded-postgres` on port 54330 (data in `.cache/pg-test`, no Docker). It never reads `DATABASE_URL` and refuses non-local hosts (decision 017).
- **Partner isolation is a standing group**: `src/test/integration/isolation.int.test.ts`. Every release must pass it, and a new Partner-owned table must be added to it or the meta-test `TC-TEN-15` fails.

```ts
import { setupTestDb } from "@/test/integration/harness";
import { makeRoom, setSetting, NOW, guest } from "@/test/integration/factories";
const t = setupTestDb();          // own schema, all migrations, tables truncated before each test
it("TC-XXX-NN …", async () => { const room = await makeRoom(t.sql); /* call services, assert with t.sql */ });
```
Files are named `*.int.test.ts` next to the service they test (`src/lib/server/`).

## Test data
- `npm run db:seed` gives 6 rooms (Sea Breeze ₹6,500 for 4 guests, Sunset ₹5,200 for 3, Coral ₹4,200 for 2, Driftwood ₹3,900 for 2, and more) and default settings. The manual cases use these figures.
- Integration tests build their own data with factory helpers (`makeRoom`, `makeBooking`), never the seed, so they do not drift when seed data changes.
- Time-dependent rules (cutoffs, holds, balance reminders) are tested with an injected clock. Manually, use the "Controlling time" tricks in the manual plan.

## Rules
- Put new domain logic in the pure core so it is unit-testable without a database.
- Contract tests for every external provider: the same suite runs against the fake and, where possible, the real provider in test mode.
- Anything flaky to automate or that needs a real provider (Razorpay, WhatsApp, SMS, Google) or an eye (look and feel) stays in the manual plan, run per release.

## E2E tests (Playwright)
- **Where:** `e2e/*.spec.ts`, ids `TC-E2E-NN`. `e2e/sanity.spec.ts` holds the `@sanity` journeys; a test tagged `@mobile` also runs on a Pixel 7 viewport.
- **The app under test:** `e2e/serve.mjs` (started by Playwright) creates a fresh database `golden_tide_e2e`, applies every migration, seeds it, adds three users (admin, staff, guest), builds into `.next-e2e` and runs `next start` on port 3100. Locally it starts a throwaway Postgres 16 with `embedded-postgres` on port 54331 (data in `.cache/pg-e2e`, no Docker); CI sets `E2E_DATABASE_URL` to a Postgres service. It refuses non-local database hosts.
- **Safety:** it never reads `DATABASE_URL`, and it blanks every payment and messaging credential (`E2E_ENV` in `e2e/fixtures.mjs`), so a run can never charge a card or message a guest even if `.env.local` holds live keys. It refuses to start if your `.env` files hold a credential-looking key that `E2E_ENV` does not blank, so a new provider key must be added there. `TC-E2E-37` checks no notification was sent.
- **Signing in:** `signInAs(context, "admin" | "staff" | "guest")` in `e2e/support.ts` mints the same JWT session cookie Auth.js issues after a real sign-in, signed with the E2E-only `AUTH_SECRET`. There is no test route or backdoor in the app (ADR 027). The staff sign-in journeys (`e2e/staff-signin.spec.ts`) sign in for real instead: they create an invite with `scripts/lib/invite.mjs`, read the key from the setup page, compute codes with `src/lib/auth/totp.ts`, and use Chromium's virtual authenticator for passkeys.
- **Isolation:** one worker, one database; each test books its own date window (`isoDaysFromToday(n)`, a different `n` per test) and restores anything global it changes (settings, room prices).
- **No retries:** a retry would rebook the same date window and fail somewhere misleading, so a flaky test is fixed, not retried.
- **Fast reruns:** `E2E_NO_BUILD=1 npx playwright test -g "TC-E2E-26"` reuses the last build (the database is still fresh). On failure CI uploads the HTML report, screenshots and traces; locally run `npm run e2e:report` or `npx playwright show-trace <trace.zip>`.

```ts
test("TC-E2E-40 staff does the thing @sanity", async ({ page, context }) => {
  await signInAs(context, "staff");
  const r = await bookViaApi(page, { checkIn: isoDaysFromToday(140), checkOut: isoDaysFromToday(141), roomId: await roomId("Coral Room") });
  // drive the UI, then assert what the app stored with withDb((sql) => sql`…`)
});
```
