# Testing

Three commands. That is the whole test tooling.

| Command | What it proves | Speed | Runs |
|---|---|---|---|
| `npm test` | Pure rules: pricing, GST, cutoff, occupancy, notification routing, settings schema, roles (`src/**/*.test.ts`) | seconds | pre-push hook, every CI run |
| `npm run test:integration` | What only Postgres can prove: no double-booking (`23P01` to 409), triggers, idempotent payments, settings round-trip, price snapshots, cron jobs, Partner isolation (`*.int.test.ts`) | 1 to 3 min | CI job `integration`; run locally before a schema or payments change |
| `npm run smoke -- <url>` | A deployed or locally built site is alive: `/` is 200, `/api/availability` returns JSON, `/api/cron/daily` is 401 without the secret, `/admin` redirects when signed out. Read-only, no browser, no database access, safe on production | seconds | CI against the built app; run it after a deploy |

Before committing: `npm run typecheck && npm run lint && npm test`. The pre-push hook (`.githooks/pre-push`) runs the same three, and CI re-checks every push. A failing test is fixed or reverted, never skipped.

## Case ids
Every feature has an id such as `F-BKG`. Every test case has `TC-<FEATURE>-<NN>` (for example `TC-BKG-03`). The same id appears in the manual plan ([manual-test-plan.md](manual-test-plan.md)) and in the automated test title, so a case can be found from either side:
```ts
it("TC-PRC-01 Sea Breeze, 2 nights, 2 guests = ₹13,650 incl. GST", …)
```
A pull request that adds a feature adds its `TC-` rows to the manual plan in the same change. Older test titles also carry `[smoke]` or `[sanity]` tags; no command filters on them any more, so new tests do not need them.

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

## Not built
End-to-end browser journeys (Playwright, 5 to 10 in CI) are on the [roadmap](roadmap.md).
