# Notifications (SMS · Telegram · email)

Every guest/staff update goes through one dispatcher, so any event can be sent over any channel, and routing, recipients and wording are configurable without code changes.

## How it works
```
notify(event, { booking?, vars?, dedupeKey? })          src/lib/server/notify.ts
  → planDeliveries()   routes × recipients × templates   src/lib/notifications/plan.ts (pure)
  → insert into notifications (queued | skipped)          outbox + log, deduped
  → channel.send()     SMS / Telegram / email             src/lib/notifications/channels/*
  → row → sent | failed  (failed rows retried by cron)
```
- `notify()` **never throws** — a messaging outage can't break a booking or payment.
- A channel is used only if (a) enabled in `settings.notifications.channels` and (b) its env credentials exist. Otherwise the row is logged as `skipped` with the reason (and printed to the console in development).
- `dedupe_key` stops duplicates (e.g. payment confirmed by both browser callback and webhook).
- Failed sends are retried by `/api/cron/notifications` and the daily cron, up to 5 attempts.

## Events

| Event | Fired when | Default routes |
|---|---|---|
| `booking.pending` | booking created, awaiting deposit | operator: Telegram |
| `booking.confirmed` | deposit paid, or booking created with online payment off | guest: SMS · operator: Telegram |
| `booking.meals_updated` | guest edits meals | guest: SMS · operator: Telegram |
| `booking.cancelled` | staff cancel in the admin | guest: SMS · operator: Telegram |
| `booking.updated` | staff change dates, rooms or guests in the admin | guest: SMS · operator: Telegram |
| `booking.balance_reminder` | daily cron, N days before check-out (`balanceReminderDaysBefore`, default `[1, 0]`) | guest: SMS |
| `booking.fully_paid` | desk payments cover the total (admin) | guest: SMS |
| `payment.conflict` | paid after hold expired and room taken | operator: Telegram, SMS |
| `order.placed` / `order.updated` | nothing yet: for à la carte ordering, which is deferred | kitchen: Telegram |
| `kitchen.daily_summary` | daily cron — tomorrow's meal counts | kitchen: Telegram |
| `whatsapp.allowance` | our WhatsApp number reaches the reminder, and again at the limit; once each a month ([below](#whatsapp-our-number-and-its-monthly-allowance)) | operator: Telegram, email |

Audiences: **guest** (booking phone, by SMS only), **operator**, **kitchen** (recipient lists in settings).

## Configuration
**Edit it at `/admin/settings/notifications`** (admin only): master switch, channels on/off (with whether each channel's keys are set), staff and kitchen recipients (phones normalised to E.164, Telegram chat ids or @channel), a matrix of which message goes to whom on which channel (guests by SMS only; email only for the WhatsApp replies reminder), message wording per event and audience (only edited wording is stored; **Reset to default** restores it), and balance reminder days. Provider template mappings (`smsTemplates`) are kept as they are and still set by SQL. Every save is in the audit log.

All of it lives in the `settings` row with key `notifications` (schema: `src/lib/notifications/config.ts`). Example:

```sql
insert into settings (partner_id, key, value)
select id, 'notifications', '{
  "enabled": true,
  "channels": { "sms": false, "telegram": true, "email": true },
  "recipients": {
    "operator": { "telegram": ["-1001234567890"], "sms": ["+919800000000"], "email": [] },
    "kitchen":  { "telegram": ["-1009876543210"], "sms": [] }
  },
  "routes": {
    "booking.confirmed": { "guest": ["sms"], "operator": ["telegram"] }
  },
  "templates": {
    "booking.confirmed.guest": "Namaste {{guestFirstName}}! Booking {{reference}} confirmed for {{checkIn}}."
  },
  "smsTemplates": {
    "booking.confirmed.guest": { "templateId": "6650...", "params": ["reference", "checkIn"] }
  },
  "balanceReminderDaysBefore": [1, 0]
}'::jsonb
from partners where slug = 'golden-tide-retreat'
on conflict (partner_id, key) do update set value = excluded.value;
```
> `routes` replaces the whole default routes map when set — include every event you want. Only `whatsapp.allowance` keeps its default when it is missing.

### Template variables (booking events)
`reference, guestName, guestFirstName, guestPhone, numGuests, checkIn, checkOut, nights, rooms, total, deposit, depositPaid, balance, mealSummary, mealDetail, mealCutoff, manageUrl, propertyName, propertyPhone`
Extra per event: `payment.conflict` → `amount, paymentId`; `whatsapp.allowance` → `used, limit, effect`; `kitchen.daily_summary` → `date, breakfast, lunch, dinner, detail`.

Default wording: `src/lib/notifications/templates.ts`. Override any `event.audience` in `templates`.

## Channels

### Telegram (recommended for staff — free, instant)
Env: `TELEGRAM_BOT_TOKEN`.
1. Talk to **@BotFather** → `/newbot` → copy token.
2. Create an "Operator" and/or "Kitchen" group, add the bot.
3. Send any message in the group, then open `https://api.telegram.org/bot<TOKEN>/getUpdates` and copy the `chat.id` (negative for groups).
4. Put chat ids in `recipients.operator.telegram` / `recipients.kitchen.telegram`.

### SMS
Env: `SMS_PROVIDER=msg91` + `MSG91_AUTH_KEY`, **or** `SMS_PROVIDER=twilio` + `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM`.
- India requires **DLT registration** (entity + sender id + each template) for all commercial SMS. With MSG91, map each `event.audience` to its DLT template id in `smsTemplates`; `params` fill `var1…varN`.
- SMS is disabled by default (`channels.sms: false`), so guests get no automatic booking message until it is set up. They see their booking and its link on the site.

### Email (staff, WhatsApp replies reminder only)
Env: the account email settings, `EMAIL_PROVIDER`, `EMAIL_FROM`, `RESEND_API_KEY` ([configuration.md](configuration.md)). Goes to `recipients.operator.email`, or to `property.email` when that is empty. Booking messages are not offered by email, because they hold guests' details and the privacy policy names no email service for them.

## WhatsApp: our number and its monthly allowance
WhatsApp is not a notification channel. Our number answers guests' chats only (plan 16, ADR 037), so `notify()`, its retries and staff resends cannot reach it. Settings saved before this change that name WhatsApp are read as SMS for guests and Telegram for staff; WhatsApp numbers and template mappings saved for staff are dropped at the next save.

Everything sent on the number goes through `sendWhatsappMessage()` in `src/lib/server/whatsapp-send.ts`; a unit test fails if other code uses Meta's API. Nothing calls it yet: staff replies come in S3 and the agent in S4.

```
sendWhatsappMessage({ to, text, kind, forPlatform, key })
  → lock the number, count, refuse or save a row in whatsapp_sends (committed)
  → Meta → delivered or failed, from the status updates on /api/webhooks/whatsapp
```
- **What counts:** messages delivered this month, plus any still on their way (Meta tries for 30 days). A place is taken before sending, so simultaneous sends cannot pass the limit. Meta refusing or failing a message gives its place back.
- **Same `key`, one message.** A retry returns `duplicate`. After `failed` the key may be used again. `unknown` means Meta gave no clear answer: it may have gone out, so it stays counted and is not sent again.
- **From the reminder (950)** only `kind: "handover"` goes out, staff replies included. **At the limit (1,000)** nothing does, until the 1st of the next month.
- **The Partner's share (700):** chats with `forPlatform: true` use at most the rest (300), handovers included. The Partner's own guests may use the whole allowance.
- **Reminders** go out once at 950 and once at 1,000 (`whatsapp.allowance`). Set up Telegram or email first, or the reminder is only logged as skipped.
- Messages sent on the number from outside the app are counted when Meta reports them.
- Call it outside `withPartner()`: the place must be saved before Meta is asked. It throws otherwise.

The limits are settings ([configuration.md](configuration.md#whatsapp)). `getWhatsappAllowance()` gives this month's count for a screen.

**What Meta says**, read on 2026-12-24: each number has 1,000 free *delivered* service messages a month, from people and automation alike; the month starts at 12am in the messaging account's time zone; without a payment method nothing is delivered beyond that ([pricing](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)). "Delivered" may be skipped when the guest reads at once, so "read" counts as delivered ([status updates](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/status)). Meta does not say whether chats started from an ad (free entry points) use the 1,000; we count them, to be safe.

## Adding a channel (e.g. push)
1. Add `"push"` to `CHANNELS` in `src/lib/notifications/types.ts`.
2. Implement `NotificationChannel` in `src/lib/notifications/channels/push.ts` (`isConfigured()` from env, `send()`).
3. Register it in `channels/index.ts`; add it to the `channels` and `recipients` schema in `config.ts`.
4. Guest recipient resolution lives in `plan.ts` (email to guests: use `booking.guestEmail`, and name the service in the privacy policy first).

## Adding an event
1. Add it to `NOTIFICATION_EVENTS` (`types.ts`).
2. Add default text in `templates.ts` and default routes in `config.ts`.
3. Call `notify("your.event", { booking, dedupeKey })` where it happens.
4. Document it in the table above.

## Inspecting delivery
```sql
select created_at, event, audience, channel, recipient, status, last_error
from notifications order by created_at desc limit 50;
```
