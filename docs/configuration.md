# Configuration

Two places:
- **Environment variables** — secrets and infrastructure. Never in the DB or git.
- **`settings` table** — business rules, editable at runtime from `/admin/settings` (admin only; deposit, meals, GST, booking rules, property, WhatsApp replies, notifications at `/admin/settings/notifications` and theme at `/admin/settings/theme`). Typed with defaults in `src/lib/settings.ts`; a missing or invalid row falls back to defaults (invalid rows log a warning).

## Environment variables
See `.env.example` (copy to `.env.local` for development).

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | ✅ | Postgres connection string. Supabase: **Transaction pooler** URI (port 6543). |
| `DATABASE_POOL_MAX` | | Connections per instance (default 5, minimum 3). **Don't use 1** with a transaction pooler: concurrent queries get pipelined on one connection and hang. |
| `NEXT_PUBLIC_SITE_URL` | ✅ prod | Absolute base URL for links in messages. Production: `https://discovertarkarli.com`. |
| `NEXT_PUBLIC_MEDIA_BASE_URL` | — | Public folder of the marketing photos. Defaults to the Supabase Storage bucket set in `src/lib/images.ts`. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | — | Photo storage: Partner photo uploads on the site, and `npm run photos:upload` on your machine. Server only. Without both, the photo screen says uploads are not switched on. The key opens the whole Supabase project, so set it for **Production only**, never for previews. |
| `CRON_SECRET` | ✅ prod | Bearer token for `/api/cron/*`. The `daily` job on Google Cloud sends it. |
| `AUTH_SECRET` | ✅ prod | Signs session cookies. `openssl rand -base64 32`. |
| `AUTH_URL` | | The site's own address, for Auth.js. Set to the same value as `NEXT_PUBLIC_SITE_URL` on Google Cloud (`infra/gcp/main.tf`). Not needed for local development. |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | for Google sign-in | OAuth client; see [auth.md](auth.md). |
| `EMAIL_PROVIDER`, `EMAIL_FROM`, `RESEND_API_KEY` | | Optional email for setup links, application news and the WhatsApp replies reminder (`resend`). Without them `/admin/team` shows a link to copy or send on WhatsApp. On Google Cloud, `email_from` in `infra/gcp` sets the first two. |
| `ADMIN_EMAILS`, `STAFF_EMAILS` | | Comma-separated allow-lists for staff/admin roles. Google Cloud sets only `ADMIN_EMAILS`; `STAFF_EMAILS` is not in `infra/gcp/main.tf`, so on the live site invite staff from `/admin/team`. |
| `PAYMENT_PROVIDER` | | `razorpay` (default). |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | for payments | Enables online deposits. |
| `RAZORPAY_WEBHOOK_SECRET` | for payments | Verifies webhooks. |
| `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_API_VERSION` | to send on WhatsApp | Meta Cloud API. The access token and the number's id together switch on **sending**, for guests' chats only and within the monthly allowance ([notifications.md](notifications.md#whatsapp-our-number-and-its-monthly-allowance)). The version defaults to `v27.0`. |
| `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | to receive WhatsApp messages | The Meta app's secret, which signs each webhook call, and a random value you also type into Meta's webhook form. Receiving needs these two and `WHATSAPP_PHONE_NUMBER_ID`, not the access token. |
| `TELEGRAM_BOT_TOKEN` | for Telegram | |
| `SMS_PROVIDER` | for SMS | `msg91` or `twilio`. |
| `MSG91_AUTH_KEY` | msg91 | |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` | twilio | |

**Build and deploy** (set by the build itself, or left alone):

| Variable | Purpose |
|---|---|
| `NEXT_OUTPUT` | `standalone` makes the small server used in the `Dockerfile`. |
| `RUN_MIGRATIONS` | `true` makes `npm run vercel-build` apply migrations outside a Vercel production build. |
| `DB_SEED_ON_BUILD` | `true` also runs the idempotent sample-data seed in that build. |

**Test-only** (never set on a host; see [testing.md](testing.md)):

| Variable | Purpose |
|---|---|
| `TEST_DATABASE_URL` | Postgres for integration tests. Unset: a throwaway embedded Postgres on port 54330. |
| `ALLOW_REMOTE_TEST_DB` | `1` lets integration tests use a database that is not local. They create and drop schemas, so never point them at production. |
| `E2E_DATABASE_URL` | Postgres server for E2E runs (CI's service); `golden_tide_e2e` is created on it. Unset: embedded Postgres on port 54331. |
| `E2E_NO_BUILD` | `1` reuses the last E2E build in `.next-e2e` instead of rebuilding. |
| `E2E_REUSE` | `1` (local only) lets Playwright reuse an E2E server already running on port 3100. Its database is not reset, so booking tests may then fail. |
| `NEXT_DIST_DIR` | Build output folder. Default `.next`; E2E builds use `.next-e2e` so they never clobber `next dev`. |

## Settings (`settings` table)
Each group is one row: `key` = group name, `value` = JSON (partial is fine — missing fields use defaults).

### `deposit`
| Field | Default | |
|---|---|---|
| `type` | `"percent"` | `percent` or `fixed` |
| `value` | `30` | % of total incl. GST, or ₹ amount |

### `meals`
| Field | Default | |
|---|---|---|
| `breakfastIncluded` | `true` | |
| `breakfastPrice` | `350` | ₹/person when not included |
| `lunchPrice` | `550` | ₹/person excl. GST |
| `dinnerPrice` | `650` | ₹/person excl. GST |
| `cutoffTime` | `"18:00"` | HH:mm property time |
| `cutoffDaysBefore` | `1` | days before the meal's date |

### `tax`
| Field | Default | |
|---|---|---|
| `profile` | `"unregistered"` | `unregistered`, `regular` or `composition`. GST is charged only for `regular` with a valid `property.gstin`; otherwise the rates below are ignored |
| `roomRateLow` / `roomRateHigh` | `5` / `18` | % |
| `roomThreshold` | `7500` | ₹ per room-night |
| `foodRate` | `5` | % |
| `intraState` | `true` | CGST+SGST vs IGST display |

### `booking`
| Field | Default | |
|---|---|---|
| `minNights` / `maxNights` | `1` / `30` | |
| `maxAdvanceDays` | `365` | |
| `holdMinutes` | `15` | pending hold length |
| `paymentsEnabled` | `true` | online deposit (only if a provider is configured) |
| `checkInTime` / `checkOutTime` | `"14:00"` / `"11:00"` | |

### `property`
`name`, `timezone` (`Asia/Kolkata`), `phone`, `email`, `address`, `gstin` (empty, or 15 characters like `27ABCDE1234F1Z5`; the admin form checks the shape).

### `whatsapp`
Free replies on our WhatsApp number ([rules](notifications.md#whatsapp-our-number-and-its-monthly-allowance)). Read from the Partner that owns the number, Golden Tide.

| Field | Default | |
|---|---|---|
| `monthlyLimit` | `1000` | nothing goes out after this many in a month; cannot be set above 1,000 |
| `reminderAt` | `950` | staff are reminded, and only short handovers go out from here |
| `partnerShare` | `700` | kept for Golden Tide's guests; Platform chats share the rest |
| `timezone` | `Asia/Kolkata` | when the month starts; must match the WhatsApp account's time zone in Meta |

### `notifications`
Edited at `/admin/settings/notifications`. See [notifications.md](notifications.md).

### `theme`
Partial override of `src/theme/theme.config.ts`, edited at `/admin/settings/theme`. See [design-system.md](design-system.md).

**Stored as JSON objects.** Before 2026-11-24 the admin saved settings rows as JSON strings inside `jsonb`, which were then ignored on read. `getSettings()` now reads those old rows correctly, and saves use `sql.json()`.

## Changing a setting by SQL (the admin pages are preferred)
```sql
update settings set value = value || '{"value": 25}'
where key = 'deposit' and partner_id = (select id from partners where slug = 'golden-tide-retreat');
update settings set value = value || '{"dinnerPrice": 700}'
where key = 'meals' and partner_id = (select id from partners where slug = 'golden-tide-retreat');
```
Always name the Partner: every Partner has its own row per group, so a query with only `key` changes all of them. If the Partner has no row yet, the update changes nothing; save the group once in the admin first.

Changes apply on the next request (no cache).
