# Data model

PostgreSQL 13+ (Supabase today). Schema lives in `db/migrations/*.sql`, applied in filename order by `npm run db:migrate` and tracked in `schema_migrations`. Migrations are **append-only**: never edit one that has been applied anywhere.

Only one extension is used: `btree_gist` (standard contrib, available on every managed Postgres).

## How the tables relate
Main links only. Every Partner-owned table also has a `partner_id` ([below](#partner_id-plan-01-s1-migration-0009)); columns are in the sections that follow.

```mermaid
erDiagram
  partners ||--o{ listings : "is shown by"
  partners ||--o{ rooms : owns
  partners ||--o{ settings : configures
  partners ||--o{ partner_memberships : "gives access"
  partners ||--o{ usage_events : "views and taps"
  partners ||--o{ usage_daily : "daily totals"
  partners ||--o{ whatsapp_conversations : receives
  partners ||--o{ whatsapp_sends : "counts replies"
  partners |o--o{ partner_applications : "created on approval"
  users ||--o{ partner_memberships : has
  users ||--o{ partner_applications : submits
  users ||--o{ user_identities : "signs in with"
  users ||--o| user_totp : "authenticator app"
  users ||--o{ passkeys : has
  users ||--o{ auth_invites : "set up by"
  users |o--o{ bookings : "made while signed in"
  bookings ||--|{ booking_rooms : reserves
  rooms ||--o{ booking_rooms : "booked in"
  bookings ||--o{ booking_meals : plans
  bookings ||--o{ payments : "paid by"
  bookings |o--o{ notifications : "sent about"
  listings |o--o{ usage_events : "counted on"
  whatsapp_conversations ||--o{ whatsapp_messages : contains
```

## Tables

### `rooms`
| Column | Notes |
|---|---|
| `id` uuid | |
| `name`, `slug` (unique), `description` | |
| `max_occupancy` int | > 0 |
| `base_price` numeric | per room per night, **excl. GST** |
| `photos` text[] | public URLs (any storage host) |
| `amenities` text[] | |
| `room_type` | what guests choose, e.g. "Sea view room"; empty = sold under its own name (set in `/admin/rooms`) |
| `sort_order`, `active` | inactive rooms are hidden and unbookable |

### `bookings`
| Column | Notes |
|---|---|
| `reference` | human code `GT-XXXXXX` (no 0/O/1/I) |
| `access_token` | secret for the guest's manage link `/booking/<token>` |
| `guest_name`, `guest_phone` (E.164), `guest_email` (lower-cased) | |
| `num_guests` | sum of `booking_rooms.guests` |
| `check_in`, `check_out` | date; `check_out > check_in` |
| `status` | `pending · confirmed · checked_in · checked_out · cancelled · expired` |
| `expires_at` | hold deadline while `pending` |
| `subtotal_amount`, `tax_amount`, `total_amount`, `deposit_amount` | stored totals, kept in sync on edits |
| `deposit_paid`, `deposit_paid_at`, `balance_paid`, `balance_paid_at` | |
| `notes` | staff notes (also used to flag payment conflicts) |

### `booking_rooms`
| Column | Notes |
|---|---|
| `booking_id`, `room_id` | PK |
| `guests` | per-room headcount |
| `price_per_night`, `gst_rate` | snapshot at booking |
| `stay` daterange | `[check_in, check_out)` — **maintained by trigger** |
| `blocks_inventory` bool | true for blocking statuses — **maintained by trigger** |

**Constraint `booking_rooms_no_overlap`**: `EXCLUDE USING gist (room_id WITH =, stay WITH &&) WHERE (blocks_inventory)`. This is the double-booking guarantee — it holds under concurrency and for any code path (including manual SQL).

**Triggers**
- `booking_rooms_before_insert` (insert/update on `booking_rooms`): copies `stay` and `blocks_inventory` from the parent booking.
- `bookings_after_update`: when a booking's dates or status change, updates its `booking_rooms` (so extending a stay into an occupied range fails, and cancelling frees the room).

### `booking_meals`
| Column | Notes |
|---|---|
| `booking_id`, `date`, `meal_type` | unique together |
| `quantity` | headcount |
| `price_at_booking`, `gst_rate` | unit price snapshot (₹0/0% when included) |
| `included_free` | breakfast included in room rate |

### `payments`
Ledger for online and manual payments.
| Column | Notes |
|---|---|
| `kind` | `deposit · balance · other` |
| `provider` | `razorpay · manual · …` |
| `method` | `upi · card · cash · …` |
| `amount`, `currency` | |
| `status` | `created · paid · failed · conflict · refunded` |
| `provider_order_id`, `provider_payment_id` | unique per provider |
| `failure_reason`, `raw` (jsonb) | audit |

### `notifications`
Outbox + delivery log.
| Column | Notes |
|---|---|
| `event`, `audience`, `channel`, `recipient` | |
| `booking_id` | optional link |
| `body`, `vars` | rendered text + variables (for template-based providers) |
| `status` | `queued · sent · failed · skipped` |
| `attempts`, `last_error`, `provider_message_id`, `sent_at` | |
| `dedupe_key` (unique) | prevents duplicate sends |

### `users`, `user_identities`
Accounts for optional guest sign-in and staff access. See [auth.md](auth.md).
| Column | Notes |
|---|---|
| `email` (unique, lower-case), `email_verified_at` | null for future phone-only users |
| `phone` (unique, E.164), `phone_verified_at` | future phone OTP |
| `name`, `image` | from Google profile |
| `role` | `guest · staff · admin`, set from env allow-lists at each Google sign-in |
| `is_platform_admin` | runs discovertarkarli.com; admin at every Partner (set by `npm run auth:invite --platform-admin`) |
| `failed_signins`, `locked_until` | wrong authenticator codes in a row; code sign-in paused until `locked_until` |
`user_identities (provider, provider_account_id) → user_id` links several sign-in methods to one user.

### `partner_memberships`, `user_totp`, `passkeys`, `auth_invites`, `auth_challenges`
Staff and Partner sign-in (migration 0013, ADR 028, [auth.md](auth.md)).
| Table | Notes |
|---|---|
| `partner_memberships (partner_id, user_id)` | `role` `owner` (admin at that Partner) or `staff`. Has `partner_id` and row-level security; Partner code may read but not write it |
| `user_totp (user_id)` | `secret_enc` (AES-GCM sealed, key from `AUTH_SECRET`), `last_step` (newest 30-second step used, so a code works once) |
| `passkeys (id)` | WebAuthn credential id, `public_key`, `counter`, `transports`, `name`, `last_used_at` |
| `auth_invites` | `token_hash` (SHA-256 of the link token), `pending_secret_enc` (QR secret until confirmed), `expires_at` (24 h), `used_at` |
| `auth_challenges` | single-use WebAuthn challenges with the `origin` that asked, 5-minute `expires_at` |
The credential tables are not readable by `app_partner`.
`bookings.user_id` (nullable) links bookings made while signed in.

### `partner_applications`
A business's request to join (migration 0015, ADR 030). `user_id` is the applicant, `status` is `draft · submitted · changes_requested · approved · declined`, `details` is the form as typed (strings; rules in `lib/partner-application.ts`), `review_note`, `submitted_at`, `reviewed_at`, `reviewed_by`. `partner_id` is null until approval. At most one open application per person (partial unique index). Partner code may read its own row, never write.

### `menu_items`, `ala_carte_orders`, `ala_carte_order_items`
Created for the upcoming à la carte feature. Order items snapshot `price_at_order` and `gst_rate`.

### `partners`, `listings`
A Partner is a business listed on the Platform (slug, name, type, status `applied`/`active`/`suspended`). A listing is its public presence (title, tagline, summary, body, contact numbers, photos (public URLs in order, the first is the cover), highlights, rooms, AC kind, optional "from" price, optional `book_path`, status `draft`/`published`). Public means a published listing of an `active` Partner. Seeded by migration `0007` for three stays; Partner #1 has id `00000000-0000-4000-8000-000000000001`. See ADR 022. Partner owners edit their own row (ADR 033) and photos (ADR 034).

### `usage_events`
One row per counted tap on a listing button (`meter = enquiry_click`, `channel` whatsapp/call/maps, `src` card/detail/other) or view of a listing's own page (`meter = listing_view`, `channel = page`, `src = detail`), with `partner_id` and `listing_id`. `dedupe_key` is a unique HMAC of (visitor, listing, channel, 10-minute bucket) keyed by a salt that changes every UTC day; no IP, user agent or visitor id is stored. Written by `lib/server/enquiry-repo.ts`; migrations `0008` and `0020`. The daily job deletes rows after 13 months (`lib/usage.ts`, also quoted in the privacy policy).

### `usage_daily`
Totals of `usage_events` per Partner, Indian calendar day, `meter`, `channel` and `src` (migration 0020, plan 13 S2). Filled for every Partner by the daily job (`lib/server/platform-usage-repo.ts`), finished days only, so today is not in it. Safe to repeat, fills in missed days, and stays after the raw rows are deleted. A tap on a landing page card has no view of the listing's page: to compare taps with views, use taps with `src = detail`.

### `whatsapp_conversations`, `whatsapp_messages`
Guests' WhatsApp chats and what they sent (migration 0018, plan 16 S1). A chat is one guest on one of our numbers: unique `(partner_id, phone_number_id, user_id)`. `user_id` is Meta's id for the guest, because a guest with a WhatsApp username may have no visible number; `guest_phone` (E.164) and `guest_name` are filled when Meta sends them. A message has `kind` (Meta's type), `body` (words, button label or caption; null for a photo or voice note without words) and `sent_at`, and is unique per `(partner_id, provider_message_id)`, so a repeat delivery is saved once. Photos and voice notes themselves are not stored. The daily job deletes a chat 90 days after the guest's last message (`lib/whatsapp/retention.ts`, also quoted in the privacy policy). Written by `lib/server/whatsapp-repo.ts`.

### `whatsapp_sends`
One row per message sent on our WhatsApp number (migration 0019, plan 16 S2): the count behind the monthly allowance. Written before Meta is called, then `delivered_at` or `failed_at` from Meta's status updates. `dedupe_key` is unique per Partner among rows that have not failed; `kind` is `reply`, `handover` or `outside` (sent without the app); `for_platform` marks chats that are not about the Partner. The row's `id` goes to Meta as our reference. It holds no text and no phone number, but Meta's message id can reveal one, so the daily job deletes rows after 90 days. There is no link to a chat, so deleting a chat does not lower the count. Written by `lib/server/whatsapp-send.ts`.

### `settings`
`(partner_id, key) PK, value jsonb`. One row per Partner per settings group (`deposit`, `meals`, `tax`, `booking`, `property`, `whatsapp`, `notifications`, `theme`). Missing rows/fields fall back to code defaults. See [configuration.md](configuration.md).

### `admin_audit_log`
| Column | Notes |
|---|---|
| `partner_id` uuid | the Partner the action belongs to (references `partners`) |
| `actor_email` | who did it |
| `action` | e.g. `booking.check_in`, `booking.cancel`, `payment.manual`, `settings.save`, `room.update`, `notification.resend` |
| `entity`, `entity_id` | what it was done to (`booking`, `settings`, `room`, `menu_item`, `notification`) |
| `detail` jsonb | e.g. `{from, to}` for status changes, changed fields for settings |

Manual payments use the existing `payments` table: `provider = 'manual'`, `method` cash/upi/card/bank_transfer, and `raw = {note, recordedBy}`.

## Functions
- `expire_stale_bookings()` → marks lapsed `pending` bookings `expired` (releasing rooms via trigger). Returns count.
- `booking_status_blocks(status)` → whether a status holds inventory.

## Security
The app connects with a privileged role and does all authorization in server code. Row-level security is on for every table. Partner-owned tables have policies for the `app_partner` role, which limit each request to one Partner (migration 0011, [architecture.md](architecture.md)). There are no policies for Supabase's public `anon` and `authenticated` roles, so its public API keys can read and write nothing.

## Conventions
- Money: `numeric(12,2)` rupees in DB ↔ integer paise in code (`rupeesToPaise` / `paiseToRupeesString`).
- Dates: `date` columns are returned as `YYYY-MM-DD` strings (configured in `lib/server/db.ts`).
- Every table has `created_at`/`updated_at` (trigger-maintained) where rows change.

### `partner_id` (plan 01 S1, migration 0009)
Every Partner-owned table (`rooms`, `bookings`, `booking_rooms`, `booking_meals`, `menu_items`, `ala_carte_orders`, `ala_carte_order_items`, `payments`, `notifications`, `admin_audit_log`, `settings`, `usage_events`, `usage_daily`) has `partner_id uuid not null references partners(id)`. Existing rows belong to Partner #1 (`00000000-0000-4000-8000-000000000001`). The column has no default (dropped in migration 0010): services pass the Partner, and row-level security checks it (migration 0011). `listings` and `partner_memberships` have `partner_id` too. `rooms.slug` is unique per Partner, `booking_rooms.partner_id` is copied from its booking by the existing trigger, and `booking_rooms_no_overlap` is `(partner_id, room_id, stay)`.
