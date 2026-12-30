# HTTP API

All JSON. Errors: `{ error: string, code?: string, details?: string[] }` with status 400 (bad input), 404, 409 (room taken), 422 (rule violation), 423 (locked), 502 (provider down), 500.

## Public (guest)
| Method | Path | Body / query | Response |
|---|---|---|---|
| GET | `/go/wa/:partnerSlug`, `/go/call/:partnerSlug` | `?src=card\|detail` | 302 to the listing's `wa.me` or `tel:` link after counting the tap (never blocks); 404 if the listing is not public. Destination comes from the listing only. Disallowed in `robots.txt` |
| POST | `/api/views/:partnerSlug` | — | 204 after counting one view of the listing's page (bots, other websites and repeats within 10 minutes are not counted); 404 if the listing is not public. Sent by the page itself |
| GET | `/sitemap.xml` | — | Every public page, with hidden Partners left out |
| GET | `/robots.txt` | — | Crawling rules and the sitemap's address |
| GET | `/llms.txt` | — | Plain-text summary for AI assistants: published listings and guides, no phone numbers. Cached for an hour |
| GET | `/api/availability` | `?checkIn=YYYY-MM-DD&checkOut=YYYY-MM-DD` | `{ availableRoomIds: string[] }` |
| GET | `/api/availability/calendar` | `?from&to` (≤ 120 nights) | `{ total, free: { [date]: number } }` |
| POST | `/api/bookings` | `{ checkIn, checkOut, rooms: [{roomId, guests}], meals: [{date, mealType, quantity}], guest: {name, phone, email} }` | 201 `{ reference, paymentRequired, manageUrl }` |
| PUT | `/api/manage/:token/meals` | `{ meals: [{date, mealType, quantity}] }` (omitted slots unchanged) | `{ meals, quote }` |
| POST | `/api/manage/:token/pay` | — | `{ provider, keyId, orderId, amount, currency, prefill, holdSecondsLeft, … }` |
| POST | `/api/payments/:provider/verify` | `{ orderId, paymentId, signature }` | `{ outcome: confirmed \| already_paid \| conflict \| unknown_order }` |

The `:token` is the booking's secret `access_token` — possession = access to that booking.

## Sign-in (same-origin JSON only)
| Method | Path | Does |
|---|---|---|
| any | `/api/auth/*` | Auth.js: Google, authenticator code and passkey sign-in, sign-out |
| POST | `/api/passkey/login/options` | One-time challenge to sign in with a passkey |
| POST | `/api/passkey/register/options`, `/api/passkey/register/verify` | Add a passkey to the signed-in account; 401 when signed out |

Admin, console and application forms use Next.js server actions, not HTTP endpoints. See [auth.md](auth.md) and [admin.md](admin.md).

## Webhooks
| Path | Auth |
|---|---|
| POST `/api/webhooks/razorpay` | `X-Razorpay-Signature` HMAC with `RAZORPAY_WEBHOOK_SECRET` |
| POST `/api/webhooks/whatsapp` | `X-Hub-Signature-256` HMAC with `WHATSAPP_APP_SECRET`. Saves guests' messages, each once, and delivery updates for ours. 200 for anything signed, 400 for a bad signature, 500 when saving fails or `WHATSAPP_PHONE_NUMBER_ID` is missing, so Meta sends it again |
| GET `/api/webhooks/whatsapp` | Meta's one-time check: echoes `hub.challenge` when `hub.verify_token` is `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, else 403 |

## Cron (Bearer `CRON_SECRET`)
| Path | Does |
|---|---|
| GET `/api/cron/daily` | for every Partner, add up finished days of views and taps and delete single events past 13 months; then expire holds, balance reminders, kitchen summary for tomorrow, delete WhatsApp chats and send records past 90 days, retry notifications |
| GET `/api/cron/notifications` | retry failed notifications |

Scheduled on Google Cloud: the `daily` job calls the first one at 08:00 IST through `scripts/run-daily.mjs`. Any scheduler can call them; run only one, so the daily job does not run twice.
