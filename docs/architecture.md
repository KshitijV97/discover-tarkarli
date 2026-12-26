# Architecture

## Goals
1. **Portable** — runs on any Node host + any Postgres. Google Cloud Run and Supabase are today's hosts, not dependencies.
2. **Extensible** — payments, notification channels, invoicing and auth are behind small interfaces; adding a provider never touches booking logic.
3. **Correct by construction** — invariants (no double-booking, idempotent payments, price snapshots) are enforced in the database or a single module, not scattered in UI code.
4. **Configurable** — business rules live in the `settings` table with typed defaults in code; secrets live in env.

## Layers

```mermaid
flowchart TB
  subgraph Browser
    UI[React client components<br/>BookingFlow · MealPlanner · PayDeposit]
  end
  subgraph "Next.js server (any Node host)"
    Pages[Server components<br/>app/**/page.tsx]
    API[Route handlers<br/>app/api/**/route.ts]
    Services[Server services<br/>lib/server/*]
    Pure[Pure domain logic<br/>lib/booking · lib/notifications/plan · lib/dates · lib/money]
    Adapters[Adapters<br/>lib/payments/* · lib/notifications/channels/*]
  end
  DB[(PostgreSQL<br/>Supabase today)]
  Ext[Razorpay · WhatsApp Cloud API · Telegram · MSG91/Twilio]

  UI -->|fetch JSON| API
  UI -. imports .-> Pure
  Pages --> Services
  API --> Services
  Services --> Pure
  Services --> Adapters
  Services -->|postgres.js / SQL| DB
  Adapters --> Ext
  Ext -->|webhooks| API
```

| Layer | Folder | Rules |
|---|---|---|
| Pure domain | `src/lib/booking`, `src/lib/dates.ts`, `src/lib/money.ts`, `src/lib/settings.ts`, `src/lib/notifications/{plan,templates,context,config,types}.ts` | No I/O, no `server-only`. Imported by both client (live price preview) and server (authoritative). Unit-tested. |
| Server services | `src/lib/server/*` | Import `server-only`. Own all DB access and side effects. Recompute every price server-side — never trust the client. |
| Adapters | `src/lib/payments/*`, `src/lib/notifications/channels/*` | One file per external provider, implementing a small interface. Activate when env credentials exist. |
| HTTP | `src/app/api/**` | Thin: parse with zod → call a service → `errorResponse()`. |
| UI | `src/app/**/page.tsx`, `src/components/**` | Server components load data; client components handle interaction. Styling only via theme tokens. |

## Hosting
Where the code runs and what it talks to. Set-up, limits and rollback are in [deployment.md](deployment.md).

```mermaid
flowchart LR
  V[Visitor] --> CF[Cloudflare forwarder<br/>infra/edge]
  subgraph GCP["Google Cloud, Mumbai (infra/gcp)"]
    Site[Cloud Run service: site]
    Migrate[Cloud Run job: migrate]
    Sched[Scheduler, 08:00 IST] --> Daily[Cloud Run job: daily]
    Secrets[Secret Manager]
  end
  subgraph SB["Supabase, Mumbai"]
    DB[(Postgres)]
    Files[Photo storage]
  end
  CF --> Site
  V -->|photos| Files
  Daily -->|GET /api/cron/daily| Site
  Secrets -.-> Site
  Site --> DB
  Site -->|uploads| Files
  GH[GitHub Actions<br/>push to main, tests pass] -->|1. apply migrations| Migrate
  GH -->|2. new image| Site
  Migrate --> DB
  Vercel[Vercel copy<br/>until stage 5] --> DB
```

## Module map

```
src/
  app/
    page.tsx                       landing
    book/page.tsx                  booking flow (server loads rooms+settings)
    booking/[token]/page.tsx       guest's private manage page
    api/availability/…             room availability, calendar
    api/bookings                   create booking
    api/manage/[token]/meals|pay   guest meal edit, start deposit checkout
    api/payments/[provider]/verify browser payment callback
    api/webhooks/razorpay|whatsapp provider webhooks
    api/cron/daily|notifications   scheduled jobs (Bearer CRON_SECRET)
    api/views/[slug]               counts one view of a listing page
    api/passkey/…                  passkey challenges and registration
    go/[channel]/[slug]            counted WhatsApp and call redirects
    stays/[slug], local/[slug]     listing pages (stays; food, shops, experiences)
    stays/golden-tide-retreat      Golden Tide's own pages and policies
    privacy                        privacy policy (text in content/privacy.ts)
    partners, partners/apply       how to join, and the application form
    console, console/[slug]/…      Partner console: listing editor, photos
    setup/[token]                  one-time sign-in setup link
  auth.ts                          Auth.js config (Google, authenticator code, passkey)
  app/signin|account|admin         sign-in, guest bookings, staff area
  content/site.ts                  marketing copy + placeholder photos
  components/fx                    animation primitives (carousels, reveal, spotlight, marquee…)
  components/home                  landing page sections
  components/site                  header, footer, Google sign-in actions
  components/auth                  staff sign-in forms, passkey buttons, their server actions
  components/ui                    Button, Card, Field, Stepper
  components/i18n                  language switch, and the language for client components (useT)
  components/booking               DateRangeCalendar, RoomCard, MealPlanner, PriceSummary, BookingFlow, ManageMeals, PayDeposit
  lib/
    booking/{meals,pricing,rules,schemas}.ts   domain rules (pure)
    notifications/                 event types, config schema, templates, delivery planner, channels/
    payments/                      PaymentProvider interface, razorpay adapter, registry
    whatsapp/                      reading Meta's webhooks, allowance rules, chat retention (pure); cloud-api.ts sends
    storage/, email/               StorageProvider and EmailProvider interfaces
    i18n/                          language choice, translator, Marathi and Hindi text (pure)
    auth/                          roles, authenticator codes, invites (pure)
    server/                        db, repos, bookings, payments, notify, daily-jobs, cron, http
    settings.ts                    typed settings schema + defaults
    theme.ts                       theme → CSS variables
  theme/theme.config.ts            design tokens
db/migrations/*.sql                append-only schema history
infra/{gcp,edge}                   Google Cloud and Cloudflare setup as code (OpenTofu)
scripts/                           migrate, seed, smoke, invites, daily job, data move
```

## Key flows

### Booking
1. `/book` server component loads rooms + settings; `BookingFlow` computes a live quote client-side using the same pure `planMeals` + `computeQuote` the server uses.
2. `POST /api/bookings` → `createBooking()` validates stay/occupancy/meals, recomputes the quote, inserts `bookings` + `booking_rooms` + `booking_meals` in one transaction. The exclusion constraint rejects overlaps (→ 409).
3. Status is `pending` with a hold (`expires_at`) if online payment is active, else `confirmed`. A `booking.pending` / `booking.confirmed` notification fires.

### Deposit payment
See [payments.md](payments.md). Browser callback and webhook both call the idempotent `recordPayment()`; whichever arrives first confirms the booking.

### Notifications
`notify(event, {booking, vars, dedupeKey})` → `planDeliveries()` (pure: routes × recipients × templates) → rows in `notifications` → channel adapters send → row updated. Never throws. See [notifications.md](notifications.md).

## Partner context and row-level security (plan 01 S2, S3)
Partner-owned data is reached through one choke point, `src/lib/server/db.ts`:
- `withPartner(partnerId, fn)` opens **one transaction**, runs `set_config('app.partner_id', …, true)` and `set local role app_partner` (a `NOBYPASSRLS` role), then runs `fn` in an `AsyncLocalStorage` scope. Postgres policies (migration 0011) show and accept only rows whose `partner_id` matches, so a query that forgets its `where` still cannot touch another Partner. With no Partner set, nothing matches (fail closed). Both settings are transaction-local, so they are safe behind a transaction pooler.
- `scoped(fn)` wraps every exported repo and service function: it joins the caller's scope, or opens one for `resolvePartner()`. `partnerSql()` is the current transaction; `begin()` is a savepoint inside it. Outside any scope both throw.
- `afterCommit(fn)` defers work until the transaction has committed and drops it on rollback. `notify()` uses it, so no message goes out for a booking that rolled back; its outbox rows are written in a short transaction of their own before anything is sent.
- `db()` is only for `db.ts` and `platform-*` repos (TC-TEN-09). `withPlatform(fn)` has no Partner, so `partnerSql()` throws inside it; only `platform-*` repos may use it (TC-TEN-17).
- `resolvePartner(request?)` in `partner-context.ts` decides which Partner a request serves: Partner #1 until plan 03.
- Cross-Partner repos are named `platform-*`. They connect as the owner role, which is exempt from the policies (we do not `force row level security`, or the owner could no longer read across Partners).
- **Operational:** the migration creates the `app_partner` role and grants it table access, and the connecting role must be allowed to `set role` to it (it is made a member). On PG16+ that needs the SET option, which migration 0012 grants; if a host still refuses, `withPartner` throws an error that names the fix (`grant app_partner to <user> with set true`). Local Docker and CI connect as a superuser and cannot show this failure, so the regression test `app-partner-grant.int.test.ts` uses a non-superuser role. A request holds its transaction for its whole duration, and `notify` sends after commit.

## Languages
Wrap guest-facing text in `t("English text")`: `getT()` from `lib/server/i18n.ts` in server components, `useT()` in client components. Use `t.count(n, "night", "nights")` and `t.date(d)` for counts and dates. Then add the Marathi and Hindi to `lib/i18n/messages.ts`; the unit tests fail until both are there. A phrase that reaches `t()` through a variable also goes in the list in `messages.test.ts`. Text a Partner writes shows as written unless the same words are in the list.

## Extension points

| To add… | Do this |
|---|---|
| A payment provider (Stripe, Cashfree…) | Implement `PaymentProvider` in `lib/payments/<name>.ts`, register in `lib/payments/index.ts`, add a webhook route. |
| A notification channel (push, Slack…) | Add the name to `CHANNELS` in `notifications/types.ts`, implement `NotificationChannel` in `channels/<name>.ts`, register in `channels/index.ts`. |
| A notification event | Add to `NOTIFICATION_EVENTS`, add default templates + routes, call `notify()` where it happens. |
| A business setting | Add a field (with default) to the zod schema in `lib/settings.ts`; it's immediately readable via `getSettings()`. |
| A schema change | New file `db/migrations/NNNN_description.sql`; never edit applied migrations. |
| External invoicing (Frappe Books…) | Planned `InvoiceProvider` interface fed from `bookings` + `booking_rooms` + `booking_meals` + `payments` (all carry price and GST snapshots). |
| An account-email provider | Implement `EmailProvider` in `src/lib/email/index.ts` and add it to `PROVIDERS`. |
| A question on the Partner application | Add it to `APPLICATION_FIELDS` and the schema in `lib/partner-application.ts`, the form in `app/partners/apply/ApplyForm.tsx`, the facts in `app/admin/applications/page.tsx`, and the insert in `decideApplication()`. |
| A photo store (S3, R2…) | Implement `StorageProvider` in `src/lib/storage/index.ts`. |
| A sign-in method (phone OTP, email link…) | Add an Auth.js provider in `src/auth.ts` and call `upsertIdentityUser()`; see [auth.md](auth.md). |
