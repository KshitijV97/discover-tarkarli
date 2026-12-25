# Development

## Prerequisites
Node 22+ (passkey sign-in needs it; CI and the `Dockerfile` use 22), and Docker for the local Postgres. Tests need no Docker.

## Setup
```bash
cp .env.example .env.local
npm install
npm run db:up        # Postgres 16 on localhost:54329
npm run db:migrate
npm run db:seed
npm run dev          # http://localhost:3000
```
Reset the local DB: `docker compose down -v && npm run db:up && npm run db:migrate && npm run db:seed`.

## Scripts
| Script | |
|---|---|
| `dev` / `build` / `start` | Next.js |
| `typecheck` | `tsc --noEmit` |
| `lint` | ESLint (next/core-web-vitals) |
| `test` | Vitest unit tests (`src/**/*.test.ts`) |
| `test:integration` | Integration tests on real Postgres 16 (`*.int.test.ts`). Starts a local throwaway Postgres if `TEST_DATABASE_URL` isn't set |
| `e2e:sanity`, `e2e` | Browser journeys on a fresh database; `e2e:report` opens the last report |
| `auth:invite`, `partner:status` | Invite a person ([auth.md](auth.md)); list or hide a Partner ([admin.md](admin.md)) |
| `photos:upload` | Resize and upload the site's own photos ([design-system.md](design-system.md)) |
| `smoke` | `npm run smoke -- <baseUrl>`: read-only HTTP checks against a running site, safe on production |
| `prepare` | Runs on `npm install`; points git at `.githooks/` so the pre-push gate runs |
| `db:up` | start local Postgres (Docker) |
| `db:migrate` | apply new `db/migrations/*.sql` to `DATABASE_URL` |
| `db:seed` | idempotent sample rooms, menu, settings |

## Testing payments locally
Set test keys in `.env.local` (`RAZORPAY_KEY_ID=rzp_test_…`). The browser callback confirms payments locally; webhooks need a tunnel. Signed requests can be simulated — see `src/lib/payments/razorpay.test.ts`.

## Testing notifications locally
Without credentials, every delivery is logged in `notifications` as `skipped` and printed to the dev console — you can see exactly what would be sent. Add `TELEGRAM_BOT_TOKEN` + a chat id for a real, free end-to-end test.

## Conventions
- **Money** = integer paise in code. Use `rupeesToPaise`, `paiseToRupeesString`, `formatINR`.
- **Dates** = `ISODate` strings. Use helpers in `lib/dates.ts`; never `new Date("YYYY-MM-DD")` arithmetic in local time.
- **Pure vs server**: domain rules go in `lib/booking` / `lib/notifications` (pure, tested). DB and side effects only in `lib/server` (`import "server-only"`).
- **Never trust the client**: API routes validate with zod; services recompute prices.
- **Config over constants**: business values belong in `settings` (with a default in `lib/settings.ts`).
- **Styling**: theme tokens only (see design-system.md).
- **Migrations**: append-only, numbered `NNNN_name.sql`. Two files are numbered 0019 (room capacity and WhatsApp sends); both may be applied already, so leave them. Take the next free number, and check open pull requests for it first.
- **Notifications**: call `notify()` after the DB commit; pass a `dedupeKey` for anything that may be triggered twice.
- **Docs**: update `docs/` in the same commit as the behaviour change. [MANIFEST.md](MANIFEST.md) says which doc covers which file, and `./scripts/verify-docs.sh` checks the docs. It needs only Python 3 and git.

## Git workflow
Branch, pull request, owner merges: see [release-process.md](release-process.md). The pre-push hook (`.githooks/pre-push`) runs typecheck, lint and unit tests, and CI repeats them with the integration, browser and container checks.
