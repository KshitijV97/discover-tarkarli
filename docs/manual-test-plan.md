# Manual test plan

How to test every built feature by hand. Strategy and automation: [testing.md](testing.md).

**How to read a case:** `Suite` = smallest suite containing it (**S**moke ⊂ sa**N**ity ⊂ **R**egression, so a Smoke case is also run in Sanity and Regression). `Auto` = the highest level it can be automated at (`unit`, `int` = integration, `e2e`, `manual` = needs a real provider or human judgement).

## 0. Setup

### Environment
```bash
docker compose down -v        # wipe local DB (optional, for a clean run)
npm run db:up && npm run db:migrate && npm run db:seed
npm run dev                   # http://localhost:3000
```
Copy `.env.example` to `.env.local`. Choose a **mode**, because behaviour differs:

| Mode | Env | What happens |
|---|---|---|
| **A. Bare** | no payment or channel keys | Bookings confirm instantly; notifications are logged as `skipped`. Use for most cases. |
| **B. Payments** | `RAZORPAY_*` test keys + webhook secret | Bookings stay `pending` until the deposit is paid. Needed for `TC-PAY-*`. |
| **C. Channels** | Telegram / SMS credentials | Notifications really send. Needed for `TC-NTF-06`. |

### Test accounts
- **Guest:** any Google account not in the lists below.
- **Staff:** a Google account whose email is in `STAFF_EMAILS`.
- **Admin:** a Google account whose email is in `ADMIN_EMAILS`. Restart the dev server after changing the lists.
- **Without Google:** invite any of these with `npm run auth:invite` and sign in with an authenticator app ([auth.md](auth.md#partner-and-staff-sign-in-authenticator-code-and-passkeys)). Only the cases that name Google need the OAuth client.

### Razorpay test payments (Mode B)
Use Razorpay's published test values: card `4111 1111 1111 1111`, any future expiry, any CVV, any OTP; UPI `success@razorpay` succeeds and `failure@razorpay` fails. Details: [owner checklist](owner-checklist.md).

### Useful queries
```bash
psql postgres://postgres:postgres@localhost:54329/golden_tide
```
```sql
select reference, status, total_amount, deposit_amount from bookings order by created_at desc limit 5;
select created_at, event, audience, channel, status from notifications order by created_at desc limit 10;
select * from payments order by created_at desc limit 5;
```
(Column names: check `docs/data-model.md` if a query errors.)

### Controlling time
- **Meal cutoff now:** in `/admin/settings` → Meals set `cutoffTime` to `00:00` and `cutoffDaysBefore` to `1`. Tomorrow's meals are now locked. Restore to `18:00` / `1` afterwards.
- **Hold expiry:** set `holdMinutes` to `1`, create a pending booking (Mode B), wait 2 minutes, then call the cron (below).
- **Cron:**
  ```bash
  curl -i -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/daily
  ```

### Worked numbers used below (seed rooms, GST-registered)
The default is unregistered, which adds no GST. For these numbers, first set Admin → Settings → GST registration to "Registered (regular)" and save a GSTIN such as `27ABCDE1234F1Z5` under Property. Restore both afterwards.

| Scenario | Room | GST | Total | Deposit (30%, rounded up) |
|---|---|---|---|---|
| Sea Breeze, 2 nights, 2 guests, free breakfast only | 13,000 | 5% = 650 | **13,650** | **4,095** |
| Same + dinner for 2 on night 1 | +1,300 food | +65 | **15,015** | **4,505** (4,504.50 rounded up) |
| Same as row 1 but `tax.roomThreshold` = 6000 | 13,000 | 18% = 2,340 | **15,340** | **4,602** |

## Smoke suite (S) · target ≤ 10 min

Run after every deploy. Cases are marked **S** below; this is the checklist:
`TC-UI-01`, `TC-AVL-01`, `TC-BKG-01`, `TC-MEAL-01`, `TC-PRC-01`, `TC-NTF-01`, `TC-CRN-01`, `TC-AUTH-01`, `TC-ADM-01`, `TC-SET-01`, `TC-SEC-01`, `TC-PAY-01` (Mode B only).

## Cases

### F-UI · Public site
| ID | Case | Steps | Expected | Suite | Auto |
|---|---|---|---|---|---|
| TC-UI-01 | Home loads | Open `/` | Hero, rooms, footer render; no console errors; property name/phone match settings | S | e2e |
| TC-UI-02 | Mobile layout | Browser at 375 px wide; scroll `/`, `/book`, `/food` | No horizontal scroll; buttons and links ≥ 44 px tall | N | manual |
| TC-UI-03 | Reduced motion | Enable "reduce motion" in the OS; reload `/` | Marquees, parallax and reveals do not animate | R | manual |
| TC-UI-04 | 404 page | Open `/does-not-exist` | Branded not-found page with a way home | R | e2e |
| TC-UI-05 | Footer follows settings | Admin changes property phone; reload `/` | Footer shows the new phone with no redeploy | N | manual |
| TC-UI-06 | Menu page | Open `/food` | Menu items and prices listed; prices exclude GST | N | e2e |
| TC-UI-08 | Link previews | `curl -s <site>/ \| grep -E 'og:\|twitter:\|canonical'`; repeat for `/book`, `/food`; open `<site>/opengraph-image` | Each page has its own title, description and canonical; `og:image`/`twitter:image` are absolute URLs to a 1200×630 PNG under 300 KB; `twitter:card` is `summary_large_image` | N | unit + manual |
| TC-UI-09 | Cancellation and pet policy | Open `/stays/golden-tide-retreat/policies`; then follow the link from the footer, the pets section, the guest details step and a booking page | Page shows the three refund tiers, how to cancel and the pet charge rule. From the guest details step it opens in a new tab and the booking in progress is kept | N | e2e |
| TC-UI-10 | Policy outlives the listing | Hide Golden Tide at `/admin/partners`; open its stay page and its policy page; list it again | Stay page is 404; policy page still loads, because existing bookings link to it | R | e2e |
| TC-UI-12 | Privacy policy | Open `/privacy`; then follow the link from the footer, the sign-in page, the guest details step and the Partner application | Page loads signed out, has a Google sign-in section and a contact email, and does not scroll sideways on a phone | N | e2e |
| TC-UI-14 | Language | Set the phone or browser to Marathi, then Hindi, then French; open the site; switch language from the menu; come back later | Opens in Marathi, Hindi, then English. The switch works at once, keeps a booking being filled in, and is remembered. Text reads naturally and is not cut off | N | unit (TC-I18N-01 to 04), e2e (TC-E2E-58 to 60) |
| TC-SEO-01 | Facts for search engines | Run a stay page, a guide and the home page through Google's Rich Results Test | No errors; the facts match what the page shows; no Partner phone number | R | unit, e2e |
| TC-SEO-02 | Listing text is safe | A listing whose text contains `</script>` | The text cannot leave the facts block | S | unit |
| TC-SEO-03 | Titles and descriptions | View a listing's page source | Title says what it is and where; description is at most 160 characters | N | unit |
| TC-SEO-04 | Sitemap follows the switch | Hide Golden Tide at `/admin/partners`; open `/sitemap.xml`; list it again | Its pages are gone, then back | R | unit |
| TC-SEO-05 | `/llms.txt` | Open it | Stays and guides with links; no phone numbers | N | unit, e2e |
| TC-SEO-06 | After a deploy | `npm run smoke -- <site>` | The sitemap and `/book` load | S | smoke |
| TC-SEO-07 | AI crawlers are let in on the live site | Open `https://discovertarkarli.com/robots.txt` | Only our rules and the sitemap line. A block "managed by Cloudflare" that disallows AI bots must be switched off ([runbook](runbook.md#search-and-ai-visibility)) | R | manual |
| TC-GDE-01 | Guides are complete | — | Each has a short answer, three questions, sources and a date | N | unit |
| TC-UI-07 | Theme tokens only | `grep -rE "#[0-9a-fA-F]{6}\|bg-(red\|blue\|green\|gray)-" src/components src/app` | No matches (theme tokens only) | R | unit (lint) |

### F-AVL · Availability
| ID | Case | Steps | Expected | Suite | Auto |
|---|---|---|---|---|---|
| TC-AVL-01 | Calendar loads | Open `/book` | Calendar shows; free-room counts per night | S | e2e |
| TC-AVL-02 | Booked room disappears | Book Sea Breeze for dates D1–D3 (TC-BKG-01). Search D1–D3 again | Sea Breeze not offered; other rooms are | N | int |
| TC-AVL-03 | Same-day turnover | With a booking checking out on D, search a stay checking in on D | Room is available | N | int |
| TC-AVL-04 | Sold-out night | Book all 6 rooms for one night | That night is marked sold out in the calendar | R | int |
| TC-AVL-05 | Bad range | `curl "localhost:3000/api/availability?checkIn=2030-01-05&checkOut=2030-01-05"` | 400 with an error body (not 500) | R | unit |
| TC-AVL-06 | Calendar cap | `curl ".../api/availability/calendar?from=2030-01-01&to=2031-01-01"` | 400 (limit 120 nights) | R | unit |

### F-BKG · Booking
| ID | Case | Steps | Expected | Suite | Auto |
|---|---|---|---|---|---|
| TC-BKG-01 | Happy path (Mode A) | `/book` → Sea Breeze, 2 nights, 2 guests → enter name, phone, email → confirm | Confirmation with reference; status `confirmed`; manage link opens | S | e2e |
| TC-BKG-02 | Occupancy limit | Pick Coral (max 2), set 3 guests | Blocked with a clear message; no booking created | N | unit |
| TC-BKG-03 | Multi-room | Book Sea Breeze + Sunset, same dates | One booking, two rooms, total is the sum | N | int |
| TC-BKG-04 | Min/max nights | Admin: `minNights` = 2. Try 1 night. Then `maxNights` = 3, try 4 | Both rejected with messages; restore defaults | N | unit |
| TC-BKG-05 | Advance limit | Admin: `maxAdvanceDays` = 30. Try a date 60 days out | Rejected | R | unit |
| TC-BKG-06 | Past dates | Pick yesterday as check-in (edit URL or form) | Rejected | R | unit |
| TC-BKG-07 | Double-booking race | Open `/book` in two tabs, same room and dates. Submit tab 1, then tab 2 | Tab 2 gets "no longer available" (HTTP 409); only one booking exists | N | int |
| TC-BKG-08 | Guest field validation | Submit with bad email, short phone, empty name | Field-level errors; nothing created | N | unit |
| TC-BKG-09 | Server price authority | `curl -X POST /api/bookings` with valid body **plus** `"total": 1` | Created booking has the server-computed total | R | int |
| TC-BKG-10 | Pending hold (Mode B) | Create booking | Status `pending`; room blocked for others; deposit prompt shown | N | int |
| TC-BKG-11 | Hold expiry (Mode B) | `holdMinutes`=1; create booking; wait; run cron | Status `expired`; room bookable again | R | int |
| TC-BKG-12 | Malformed body | `curl -X POST /api/bookings -d 'not json'` | 400 JSON error | R | unit |
| TC-BKG-13 | Deadlock in a race | Postgres reports a deadlock while guests race for one room | The booking is retried; a loser gets 409 "just booked", never a 500 | R | int |

### F-MEAL · Meals
| ID | Case | Steps | Expected | Suite | Auto |
|---|---|---|---|---|---|
| TC-MEAL-01 | Free breakfast | Book 2 nights, 2 guests | Breakfast on the morning after each night, quantity = guests, ₹0 | S | unit |
| TC-MEAL-02 | Add dinner | Add dinner for 2 on night 1 | Food line 2 × 650 = 1,300 + 5% GST 65; total 15,015 | N | unit |
| TC-MEAL-03 | Headcount range | Try dinner for 3 with 2 guests; try −1 | Rejected; 0..guests accepted | N | unit |
| TC-MEAL-04 | Edit before cutoff | Open manage link; change lunch headcount for a future date | Saved; quote updates; `booking.meals_updated` in `notifications` | N | int |
| TC-MEAL-05 | Locked after cutoff | Set cutoff trick (see Controlling time); open manage link | Tomorrow's meals read-only; API `PUT` returns an error | N | int |
| TC-MEAL-06 | Cutoff at booking | With cutoff trick, book for tomorrow and add dinner | Tomorrow's meal cannot be added | R | unit |
| TC-MEAL-07 | Price snapshot | Book with dinner at 650. Admin sets `dinnerPrice` 700. Reopen the booking; make a new one | Old booking still 650; new booking 700 | N | int |
| TC-MEAL-08 | Breakfast not included | Admin: `breakfastIncluded` off, price 350 | Breakfast priced 350/person + 5% GST | R | unit |

### F-PRC · Pricing, GST, deposit
| ID | Case | Steps | Expected | Suite | Auto |
|---|---|---|---|---|---|
| TC-PRC-01 | Base example | Sea Breeze, 2 nights, 2 guests, no extras | Subtotal 13,000; GST 650; total **13,650**; deposit **4,095** | S | unit |
| TC-PRC-02 | Meal GST and rounding | Add dinner for 2 | Total **15,015**; deposit **4,505** (rounded up) | N | unit |
| TC-PRC-03 | 18% slab | Admin: `roomThreshold` 6000 | Sea Breeze GST 18% = 2,340; total **15,340**; deposit **4,602**. Restore | N | unit |
| TC-PRC-04 | Fixed deposit | Admin: deposit type `fixed`, value 5000 | Deposit ₹5,000 | R | unit |
| TC-PRC-05 | Deposit fixed once paid | (Mode B) pay deposit; change deposit % in admin | Existing booking's deposit and balance unchanged | R | int |
| TC-PRC-06 | Room price snapshot | Book; `update rooms set base_price = 9000 where slug='sea-breeze-suite'` | Existing booking total unchanged; new booking uses 9000. Restore 6500 | R | int |
| TC-PRC-07 | CGST/SGST vs IGST | Toggle `tax.intraState` | Tax lines display as CGST+SGST or IGST; totals unchanged | R | unit |
| TC-PRC-08 | Tax rounded per line | Use odd prices (admin meals 551) | Each line's GST rounded individually; sum equals total | R | unit |

### F-TAX · Tax profile
| ID | Case | Steps | Expected | Suite | Auto |
|---|---|---|---|---|---|
| TC-TAX-02 | Unregistered | Default settings; book a room with dinner | No GST on rooms or meals; total = subtotal | S | unit |
| TC-TAX-03 | Composition | Profile composition, GSTIN saved | No GST | R | unit |
| TC-TAX-04 | Registering later | Book; switch to regular with a GSTIN; book again | Old booking's total unchanged; the new one has GST | N | int |
| TC-TAX-05 | GSTIN shape | Save `applied for` as the GSTIN | Refused with a message; lower case and spaces are tidied | R | unit |
| TC-TAX-06 | Half-finished setup | Profile regular without a valid GSTIN | No GST | N | unit |
| TC-TAX-07 | Stored amounts | Unregistered; book | `tax_amount` 0, total = subtotal | N | int |

### F-PAY · Online deposit (Mode B)
| ID | Case | Steps | Expected | Suite | Auto |
|---|---|---|---|---|---|
| TC-PAY-01 | Pay deposit | Create booking → Pay → test card | Status `confirmed`; confirmation page; `booking.confirmed` notification | S | manual |
| TC-PAY-02 | Failed payment | Pay with `failure@razorpay` | Stays `pending`; retry possible; hold still running | N | manual |
| TC-PAY-03 | Resume payment | Close checkout; open manage link; pay | Hold countdown shown; payment completes | N | manual |
| TC-PAY-04 | Verify idempotent | After paying, replay `POST /api/payments/razorpay/verify` with the same body | Outcome `already_paid`; one `payments` row | R | int |
| TC-PAY-05 | Webhook signature | `curl -X POST /api/webhooks/razorpay -d '{}'` with a bad signature | Rejected (4xx); nothing recorded | N | int |
| TC-PAY-06 | Browser + webhook race | Pay; deliver the webhook as well | One payment row, one confirmation notification | R | int |
| TC-PAY-07 | Late payment, room free | Let hold expire; pay anyway | Booking confirmed (late-payment handling) | R | int |
| TC-PAY-08 | Late payment, room taken | Hold expires; another guest books same room; first guest pays | `payment.conflict` to operator; booking not double-booked | R | int |
| TC-PAY-09 | Payments off | Admin: `paymentsEnabled` off | Booking confirms instantly, no checkout | N | int |
| TC-PAY-10 | No keys | Remove Razorpay env; restart | Same as Mode A | R | int |

### F-MGT · Manage booking link
| ID | Case | Steps | Expected | Suite | Auto |
|---|---|---|---|---|---|
| TC-MGT-01 | Details | Open manage link from TC-BKG-01 | Rooms, dates, meals, totals, deposit, balance correct | N | e2e |
| TC-MGT-02 | Token safety | Change one character of the token | 404, no data leaked | N | int |
| TC-MGT-03 | Inactive booking | Open link of an `expired` booking; try editing meals | Meals not editable; clear message | R | int |

### F-NTF · Notifications
| ID | Case | Steps | Expected | Suite | Auto |
|---|---|---|---|---|---|
| TC-NTF-01 | Confirmed logged | Complete TC-BKG-01; run the `notifications` query | Rows for `booking.confirmed` (guest and operator); `skipped` in Mode A | S | int |
| TC-NTF-02 | Dedupe | Replay the payment verify (TC-PAY-04) | Still one notification per audience | N | int |
| TC-NTF-03 | Routing | Check which audience gets `booking.pending` | Operator only, never the guest | R | unit |
| TC-NTF-04 | Retry | Mode C with a wrong token; create booking; fix token; run `/api/cron/notifications` | Row retried, `attempts` rises, ends `sent` | R | int |
| TC-NTF-05 | Template override | Add a `templates` override in the `notifications` setting | New wording used | R | unit |
| TC-NTF-06 | Real delivery | Mode C: book; check Telegram, SMS | Each channel delivers the right text to the right person | R | manual |
| TC-NTF-07 | Kitchen summary | Book dinner for tomorrow; run daily cron | `kitchen.daily_summary` with correct breakfast/lunch/dinner counts | N | int |
| TC-NTF-08 | Balance reminder | Booking checking out tomorrow; run daily cron | `booking.balance_reminder` created once | R | int |

### F-CRN · Daily jobs
| ID | Case | Steps | Expected | Suite | Auto |
|---|---|---|---|---|---|
| TC-CRN-01 | Cron auth | `curl -i /api/cron/daily` with no header, then with the bearer | 401, then 200 | S | e2e |
| TC-CRN-02 | Holds expire | See TC-BKG-11 | Expired and released | N | int |
| TC-CRN-03 | Idempotent run | Run daily cron twice in a row | No duplicate notifications | N | int |

### F-AUTH / F-ACC · Sign-in, roles, account
| ID | Case | Steps | Expected | Suite | Auto |
|---|---|---|---|---|---|
| TC-AUTH-01 | Google sign-in | `/signin` → Google → approve | Lands signed in (`/account`) | S | manual |
| TC-AUTH-02 | Sign out | Sign out, press Back | Protected pages redirect to `/signin` | N | e2e |
| TC-AUTH-03 | Gates when signed out | Open `/account` and `/admin` | Both redirect to `/signin` | N | e2e |
| TC-AUTH-04 | Guest vs admin area | Sign in as guest; open `/admin` | Redirected away (no admin data) | N | e2e |
| TC-AUTH-05 | Staff rights | Sign in as staff | `/admin` and bookings open; `/admin/settings` redirects to `/account` | N | e2e |
| TC-AUTH-06 | Admin rights | Sign in as admin | Settings open | N | e2e |
| TC-AUTH-07 | No self-elevation | As guest, craft a request to the settings server action | Rejected | R | int |
| TC-AUTH-08 | Invite and set up an authenticator | `npm run auth:invite -- --email you@… --partner golden-tide-retreat --role owner`; open the link on a phone; scan with Google Authenticator; enter the code | "Your authenticator app is set up" on `/signin` | S | e2e |
| TC-AUTH-09 | Code sign-in | `/signin` → Partner and staff sign-in → email and the next code | Lands on `/console`; Golden Tide card links to `/admin` | S | e2e |
| TC-AUTH-10 | Fingerprint on a real phone and laptop | Signed in as staff, `/account` → Fingerprint or face sign-in → Use fingerprint or face on this device; sign out; Sign in with fingerprint or face. Repeat in Safari and Chrome | The device asks for the fingerprint, face or screen lock, not a QR code; signed in without typing anything | S | manual |
| TC-AUTH-11 | Partner scope | Sign in as Dada's owner | Only Dada's card on `/console`; `/admin` redirects to `/account?denied=1` | S | e2e |
| TC-AUTH-12 | Invite from the site | As a platform admin, `/admin/team` → invite an email as Partner owner → Share on WhatsApp; open the link on a phone and set up | They land on `/console` with that Partner; Remove takes the access away on their next page | S | e2e |
| TC-STF-59 | Invite on WhatsApp by number | At `/admin/team`, create an invite, type a mobile number, press **Send on WhatsApp** | That person's chat opens with the message typed in; the number is not saved | N | unit, e2e |
| TC-AUTH-13 | Invited person uses Google | Invite a Gmail address, then `/signin` → Partner sign-in with Google with it | Lands on `/console` with the invited access | S | manual |
| TC-ACC-01 | History | Book while signed in; open `/account` | Booking listed; link opens the manage page | N | e2e |

### F-STF · Staff and Partner sign-in
| ID | Case | Suite | Auto |
|---|---|---|---|
| TC-STF-01 to 08 | Authenticator codes match the published test vectors, allow one step either side, and cannot be replayed | N | unit |
| TC-STF-10 to 12 | Stored authenticator secrets are encrypted; another key or a changed value is refused | N | unit |
| TC-STF-13 to 16 | An owner is admin and staff is staff at their own Partner only; the console is closed to guests | S | unit |
| TC-STF-17 to 19 | Five wrong codes pause code sign-in for 15 minutes; only a hash of a setup link is stored | N | unit |
| TC-STF-30 to 34 | Invites create access, work once, expire, and a new one replaces the old link and authenticator | S | int |
| TC-STF-35 to 38 | A right code signs in once, lockout holds, unknown emails reveal nothing, access is read fresh each time | S | int |
| TC-STF-39 to 42 | Passkey challenges work once and are capped; people see only their own passkeys and Partners | N | int |
| TC-STF-50 to 52, 58 | Invite form rules and wording, passkey error messages, and account email off until configured | N | unit |
| TC-STF-60 | A saved passkey is named after the device (iPhone, Mac, Android phone…) | N | unit |
| TC-STF-61 | After sign-in, Partners land on the console, staff on admin, guests where they were | S | unit |
| TC-STF-53 to 57 | Inviting, Google on an invited email, listing, and removing people on `/admin/team` | S | int |

### F-ONB · Partner onboarding
| ID | Case | Steps | Expected | Suite | Auto |
|---|---|---|---|---|---|
| TC-ONB-20 | Apply with Google on a phone | `/partners` → sign in with Google → fill the form → Send | "We have your application"; it appears in `/admin/applications` | S | manual |
| TC-ONB-01 to 06 | Form rules, map links, slugs, wording, emails | | | N | unit |
| TC-ONB-10 to 14 | Approve, changes, decline, stale review, limits | | | N | int |

### F-ADM / F-SET · Admin and settings
| ID | Case | Steps | Expected | Suite | Auto |
|---|---|---|---|---|---|
| TC-ADM-01 | Overview | Sign in as staff; open `/admin` | Counts: arrivals today, in house, next 7 days, pending holds. Match the DB | S | int |
| TC-ADM-02 | Bookings filter | `/admin/bookings`; change date range | Only stays overlapping the range, with reference, guest, rooms, status, total, deposit, balance | N | int |
| TC-ADM-03 | Timezone | Create a booking arriving "today" near midnight IST | Counted by property timezone, not UTC | R | unit |
| TC-SET-01 | Change deposit | Admin sets deposit 25%, saves | `/book` quote uses 25% immediately | S | int |
| TC-SET-02 | Invalid values | Enter −5, 150%, text in a number field | Rejected with a message; DB unchanged | N | unit |
| TC-SET-03 | Independent groups | Edit meals; leave tax form alone | Only meals row changes | N | int |
| TC-SET-04 | Site refresh | Change property phone | Footer and booking pages update at once | N | int |
| TC-SET-05 | Staff blocked | As staff, call the save action | Rejected | R | int |
| TC-SET-06 | Fallback to defaults | `delete from settings where key='tax'` | Site works with default tax; warning logged. Re-save from admin | R | int |
| TC-SET-07 | Save is logged | Save any group | Recent changes shows the changed fields and the admin's email | R | unit |
| TC-AUD-01 | Audit write from a server action | Save settings, theme or notification settings, or resend a message | Saves without an error page; one audit row for Partner #1 | S | int, e2e |

### F-ADM2 · Booking operations, messages, rooms and menu
| ID | Case | Steps | Expected | Suite | Auto |
|---|---|---|---|---|---|
| TC-ADM2-01 | Check-in available on arrival day | Open a confirmed booking arriving today | "Check in" and "Cancel booking…" shown | S | unit |
| TC-ADM2-02 | Check-in blocked early | Open a confirmed booking arriving next week | No check-in button; "Check-in opens on …" shown | N | unit |
| TC-ADM2-03 | Balance from ledger | Booking with deposit paid online | Total, paid and due match; failed orders not counted | S | unit |
| TC-ADM2-04 | Manual payment validation | Record more than the due amount; then ₹0 | Both refused with a message; nothing recorded | N | unit |
| TC-ADM2-05 | Check in and out | Check in, then check out | Status changes each time; both appear under History | N | int |
| TC-ADM2-06 | Cancel | Cancel a confirmed booking (confirm step) | Status cancelled; room bookable again; guest and operator told once; refund note if the deposit was paid | N | int |
| TC-ADM2-07 | Desk payments | Record ₹5,000 cash, then the rest by UPI | Due drops each time; fully paid at the end; `booking.fully_paid` once | S | int |
| TC-ADM2-08 | Hold paid at the desk | Pending hold; record the deposit | Status confirmed; hold timer cleared | N | int |
| TC-ADM2-09 | Two staff at once | Two tabs record the full balance together | Only one payment recorded | R | int |
| TC-ADM2-10 | Resend | Messages → Resend on a "not sent" row | Says the channel isn't set up; sends once it is | N | int |
| TC-ADM2-11 | Add a room | Rooms → Add a room, leave web address empty | Saved; address made from the name | S | unit |
| TC-ADM2-12 | Room validation | Negative price, 0 guests, `http://` photo | Field-level errors; nothing saved | N | unit |
| TC-ADM2-13 | Menu dish | Add a dish; then save with no price | First saves; second shows "Enter the price in rupees" | N | unit |
| TC-ADM2-14 | Room price change | Change a booked room's price | Existing booking keeps the old price; new bookings use the new one | N | int |
| TC-ADM2-15 | Hide a room | Untick "Bookable" | Room disappears from `/book`; existing bookings kept | N | int |
| TC-ADM2-16 | Staff can't edit prices | Sign in as staff; open `/admin/rooms` | Redirected to `/account` | N | e2e |
| TC-ADM2-17 | Move an upcoming booking | Change dates to next week | Saved; a date in the past is refused | N | unit |
| TC-ADM2-18 | Extend an in-house stay | Checked-in booking: move check-out a day later | Saved; check-in date can't change | N | unit |
| TC-ADM2-19 | Prices and meals on a date change | Booked room's price was raised; move the dates | Old room price kept; dinners on dropped nights removed; guest told (`booking.updated`) | S | int |
| TC-ADM2-20 | Add a room / room taken | Add a free room; then try a room booked by someone else | First saved at today's price; second refused, booking unchanged | N | int |
| TC-ADM2-21 | Extend a fully paid stay | Fully paid in-house booking: add a night | Balance due again | N | int |
| TC-ADM2-22 | Staff meal edit after cutoff | Tonight's dinner (locked for the guest): change it in the admin | Saved | N | int |
| TC-ADM2-25 | Room type | Give two rooms the same type, price and maximum guests; open `/book` | One card with "2 rooms free"; the booking names the type and the room | N | int, e2e |

### F-NTF (editor) and F-THM · Notification and theme editors
| ID | Case | Steps | Expected | Suite | Auto |
|---|---|---|---|---|---|
| TC-NTF-09 | Defaults round-trip | Open `/admin/settings/notifications`; save without changes | "saved with no changes" in Recent changes; nothing stored as wording override | S | unit |
| TC-NTF-10 | Staff numbers | Add `98200 12345`; then `12` | First saved as `+919820012345`; second refused with a message | N | unit |
| TC-NTF-11 | Routes and wording | Untick a route; edit one message | Only the edited wording is stored; route change applies | N | unit |
| TC-NTF-12 | Used for real | Add a staff SMS number and route; make a booking | `notifications` row for that number | N | int |
| TC-NTF-13 | Saved WhatsApp routes | Settings saved before plan 16 S2 name WhatsApp | Read as SMS for guests, Telegram for staff; other recipients kept | S | unit |
| TC-NTF-14 | Reminder always routed | Saved routes older than the allowance reminder | It still goes by Telegram and email; can be unticked | N | unit |
| TC-NTF-15 | Old WhatsApp message | Resend or retry a booking message logged on WhatsApp | Nothing is sent; staff are told why | S | int |
| TC-THM-01 | Theme defaults | Open `/admin/settings/theme`; save | Nothing stored | S | unit |
| TC-THM-02 | Change a colour | Change the main colour; save | Site uses it; only that value stored | N | unit |
| TC-THM-03 | Unsafe values | Type `red;}body{display:none` as a colour | Refused | R | unit |
| TC-THM-04 | Unreadable text | Set text colour to light grey | "Too low" in Readability; save refused | N | unit |
| TC-THM-05 | Reset | Reset to default (confirm) | Override removed; default look | N | int |
| TC-SET-08 | Settings stored as JSON | Save a settings group | Row is a JSON object and is read back | S | int |
| TC-SET-09 | Old string rows | A row saved before the fix | Still read correctly | R | int |

### F-SEC / F-A11Y / F-PERF · Platform quality
| ID | Case | Steps | Expected | Suite | Auto |
|---|---|---|---|---|---|
| TC-SEC-01 | Protected routes | `/api/cron/*`, `/api/webhooks/razorpay` and `/api/webhooks/whatsapp` without secrets | 401 / rejected | S | e2e |
| TC-SEC-02 | No secrets in browser | `npm run build`; `grep -r "RAZORPAY_KEY_SECRET\|AUTH_SECRET" .next/static` | No matches | R | unit (script) |
| TC-SEC-03 | Error shape | Send bad input to each API | JSON error via `errorResponse()`, no stack traces | R | int |
| TC-A11Y-01 | Keyboard only | Complete a booking with Tab/Enter/Space only | Possible; visible focus; logical order | R | manual |
| TC-A11Y-02 | Labels and contrast | Run axe (browser extension) on `/`, `/book`, `/food` | No serious or critical issues | R | e2e |
| TC-PERF-01 | Mobile speed | Lighthouse mobile on `/` | Performance ≥ 80; no layout shift on carousels | R | manual |

### Listings (F-LST, lightweight slice)
| ID | Case | Suite |
|---|---|---|
| TC-LST-02 | Draft listings and suspended Partners never appear publicly (integration test) | S |
| TC-LST-04 | The landing page lists Golden Tide, Dada Vengurlekar's Beach House and Hotel Vedansh in that order (integration test) | S |
| TC-LST-13 | WhatsApp links carry digits only and the pre-filled text (unit) | S |
| TC-LST-14 | A Partner with no number gets no WhatsApp or call link (unit) | S |
| TC-LST-15 | Unknown rooms, AC or price show honest labels (unit) | S |
| TC-LST-16 | `/stays/<slug>` resolves by Partner slug and unknown slugs return 404 | S |
| TC-LST-18 | Golden Tide's listing has its own WhatsApp and call number (integration) | S |
| TC-LST-19, 20 | Listing edits follow the application's rules, and the form is filled from the live listing (unit) | N |
| TC-LST-24 | Paragraphs survive a save from a browser (unit) | N |
| TC-MEDIA-01, 02 | A phone photo comes out upright, at every size, with no location data; files that are not photos, and tiny ones, are refused (unit) | S |
| TC-MEDIA-03, 14 | Storage uploads, deletes and never leaks its key; uploaded photos are served at their stored sizes (unit) | N |
| TC-MEDIA-04 to 08 | Photos are public at once and audited, never cross Partners, lose every size when removed, can be ordered, and stop at 12 (integration) | S |
| TC-MEDIA-11, 12 | A failed upload leaves nothing half-saved; photos and an open text edit do not clash (integration) | N |
| TC-OPS-10 to 13 | Moving the data copies every row and photo exactly, points photo links at the new place, never writes to the old one, and never overwrites bookings unless told to (unit and integration) | S |
| TC-OPS-14 | The domain forwarder keeps the real address, visitor and cookies, and never shows the hosting address (unit) | N |
| TC-OPS-15 to 17 | During the move: late changes in the old database are noticed, new rows in Mumbai are never erased, and wrong addresses or keys are refused (unit and integration) | S |
| TC-LST-21 | A saved edit is public at once, touches no other Partner and is audited (integration) | S |
| TC-LST-22 | A save from an out-of-date screen is refused (integration) | N |
| TC-LST-23 | Mistakes are named and nothing is saved (integration) | N |
| TC-E2E-54 | An owner edits their listing from the console; another Partner's listing is refused (e2e, desktop and phone) | S |
| TC-E2E-55 | An owner adds, orders and removes photos, by touch and keyboard; one bad file does not lose the rest (e2e, desktop and phone) | S |
| TC-E2E-48 | Golden Tide's card offers both "Book online" and WhatsApp (e2e) | R |
| TC-UI-13 | Buttons on the home page stay cards fit on one line (e2e, desktop and phone) | N |
| TC-CAT-20 | Migration 0014 turns the sample rooms into the owner's rooms and prices, and is safe to repeat (integration) | S |
| TC-CAT-21 | Migration 0014 keeps anything already edited in admin (integration) | S |
| TC-CAT-22 | Migration 0014 fills in blank contact details, also on an old string-encoded row (integration) | S |
| TC-CAT-23 | Migration 0014 adds contact details when no property settings were ever saved (integration) | S |
| TC-CAT-24 | Seeding again after migration 0014 does not bring the sample rooms back (integration) | S |
| TC-CAT-25 | Migration 0017 groups Golden Tide's rooms by price into two types and keeps a type already set (integration) | N |
| TC-CAT-26 | Migration 0019 sets the owner's room capacities (Rooms 3 and 4 sleep 4, the rest 3) and keeps one edited in admin (integration) | N |

### Tap tracking (F-ENQ, plan 13 S1)
| ID | Case | Suite |
|---|---|---|
| TC-ENQ-01 | A WhatsApp tap records one `enquiry_click` and 302s to `wa.me` with the listing's number and text; the call link goes to `tel:` (integration) | S |
| TC-ENQ-02 | Query parameters cannot change the destination; unknown `src` is stored as `other` (unit + integration) | S |
| TC-ENQ-03 | Same visitor, listing and channel within 10 minutes counts once; after 10 minutes twice; the key changes daily (unit + integration) | S |
| TC-ENQ-04 | A failing event write never blocks the redirect (integration) | S |
| TC-ENQ-05 | HEAD requests, crawlers and link-preview fetchers redirect but are not counted (unit + integration) | S |
| TC-ENQ-06 | `usage_events` has no column for an IP, user agent or visitor id, and a stored row contains neither (integration) | S |
| TC-ENQ-07 | Suspended Partners, draft listings, unknown slugs and unknown channels return 404 and record nothing (integration) | S |
| TC-ENQ-09 | Daily totals are per Partner, Indian day and kind; today is left out; running twice changes nothing; missed days are filled in (integration) | S |
| TC-ENQ-10 | On iOS Safari and Android Chrome the WhatsApp button opens the app as fast as a direct link, and the Call button opens the phone with the number filled in (manual) | R |
| TC-ENQ-11 | Opening a listing page counts one view; a reload within 10 minutes adds none; views and taps count separately (integration) | S |
| TC-ENQ-12 | Crawlers, other websites and hidden or unknown listings add no view; one address is capped without using up its taps (integration) | S |
| TC-ENQ-13 | Single events go after 13 months and their totals stay; the daily job covers every Partner; a failure there or in the other jobs does not stop the rest (integration) | S |
| TC-ENQ-14 | The activity page fills quiet days with zero, compares with the period before and offers only 7, 30 or 90 days (unit) | N |
| TC-ENQ-15 | Activity counts by Indian calendar day and for one Partner only (integration) | S |
| TC-E2E-62 | Opening a listing counts one view and its owner sees it in the console (e2e, desktop and phone) | N |
| TC-LST-17 | At 375 px the landing page shows three stay cards with 44 px buttons and no horizontal scroll (manual) | N |

### WhatsApp agent (F-WAA, plan 16)
| ID | Case | Suite |
|---|---|---|
| TC-WAA-01 | A text message is read with its number, guest and time (unit) | S |
| TC-WAA-02 | A guest with a WhatsApp username and no phone number is still read; without Meta's user id the phone number is used (unit) | S |
| TC-WAA-03 | Words from buttons, lists and captions are kept; other kinds keep their type (unit) | N |
| TC-WAA-04 | Every message in a batch is read; an unreadable one is skipped alone and reported without its text; an odd optional field loses nothing (unit) | N |
| TC-WAA-05 | Delivery updates, system notices and junk are ignored; zero bytes are removed (unit) | N |
| TC-WAA-06 | Only the app secret's signature is accepted (unit) | S |
| TC-WAA-10 | A signed message is saved under the Partner that owns the number (integration) | S |
| TC-WAA-11 | The same message delivered again, or several times at once, is saved once (integration) | S |
| TC-WAA-12 | A guest's messages share one chat; a late, older message does not move it back (integration) | N |
| TC-WAA-13 | A known phone number is kept when Meta stops sending it (integration) | N |
| TC-WAA-14 | A message for a number that is not ours is accepted but not saved (integration) | N |
| TC-WAA-15 | A missing or wrong signature, or no app secret on the host, is refused (integration) | S |
| TC-WAA-16 | Signed content that is not a message gets 200 (integration) | N |
| TC-WAA-17 | A failed save answers 500 with nothing half-saved, and the resend is saved (integration) | S |
| TC-WAA-18 | Meta's webhook check is answered only for our verify token (integration) | N |
| TC-WAA-19 | The daily job deletes a chat 90 days after the guest's last message, no sooner (integration) | S |
| TC-WAA-21 | A host without the number's id answers 500, so Meta keeps the message until setup is fixed (integration) | N |
| TC-WAA-20 | With the real number connected, a message sent from a phone is saved (manual) | R |
| TC-WAA-30 | Allowance defaults: 1,000, 950, 700, India time (unit) | N |
| TC-WAA-31 | Replies stop at 950, handovers at 1,000 (unit) | S |
| TC-WAA-32 | Platform chats get only what is not kept for the Partner (unit) | S |
| TC-WAA-33 | The month starts at midnight in the account's time zone, across a year end (unit) | N |
| TC-WAA-34 | A limit above 1,000 or an unknown time zone falls back to the defaults (unit) | N |
| TC-WAA-35 | Text goes to the phone number, or to Meta's guest id without one, with our reference (unit) | N |
| TC-WAA-36 | A refusal by Meta is told apart from no clear answer (unit) | S |
| TC-WAA-37 | Read and played imply delivered; sent, unknown statuses and junk are ignored (unit) | S |
| TC-WAA-38 | Only the counting sender uses Meta's API (unit) | S |
| TC-WAA-40 | A message counts at once, stays counted when delivered, and is given back when it fails (integration) | S |
| TC-WAA-41 | Twenty simultaneous sends with five left send exactly five (integration) | S |
| TC-WAA-42 | The same key sends once, even at the same moment; after a refusal it may be tried again (integration) | S |
| TC-WAA-43 | No answer from Meta: still counted, not sent twice, matched later by our reference (integration) | S |
| TC-WAA-44 | Platform chats stop at 300 while Golden Tide can still answer (integration) | N |
| TC-WAA-45 | Last month's deliveries do not count; a message still on its way does (integration) | N |
| TC-WAA-46 | A message sent outside the app is counted once; other numbers are not (integration) | N |
| TC-WAA-47 | Late and out-of-order updates never lower the count of delivered messages (integration) | N |
| TC-WAA-48 | Without credentials nothing is sent or counted; inside a transaction it is an error (integration) | N |
| TC-WAA-49 | One reminder at 950 and one at 1,000 (integration) | S |
| TC-WAA-50 | The reminder also goes by email, to the property's address unless another is set (integration) | N |
| TC-WAA-51 | Send records are deleted after 90 days (integration) | N |
| TC-WAA-53 | A reminder belongs to the month its message was counted in, even when Meta answers after midnight (integration) | N |
| TC-WAA-52 | With the real number connected, a reply arrives and its row gets `delivered_at` (manual, from S3) | R |

### Partner on/off (F-PLIST)
| ID | Case | Suite |
|---|---|---|
| TC-PAR-01 | Hiding a Partner removes it from the landing page and its stay page; listing it again restores it (integration test) | S |
| TC-PAR-02 | A change writes one audit row; repeating it changes nothing (integration test) | S |
| TC-PAR-03 | An unknown slug is rejected and every Partner shows in the console (integration test) | S |
| TC-PAR-04 | Signed in as admin, `/admin/partners` toggles a Partner and the public site updates; staff cannot open it (manual) | N |

### F-TEN · Partner isolation (automated, plan 01)
Every release must pass this group. Most cases are integration tests; TC-TEN-09 and TC-TEN-17 are unit tests.

| ID | Case | Suite |
|---|---|---|
| TC-TEN-01 | Partner A's admin cannot see Partner B's bookings, by UI, API and direct URL | S |
| TC-TEN-02 | A booking token from Partner A returns 404 on Partner B's domain | N |
| TC-TEN-03 | Same room and dates can be booked at both Partners (no overlap between them) | N |
| TC-TEN-07 | Every partner-owned table has a non-null `partner_id`; existing rows belong to Partner #1 | N |
| TC-TEN-08 | Double-booking within one Partner still returns 409 (`23P01`) | S |
| TC-TEN-09 | A unit test fails if any file under `src/lib/server` (except `db.ts` and `platform-*`) calls `db()` directly | N |
| TC-TEN-17 | Only `platform-*` repos use `withPlatform`, and app code outside `src/lib/server` cannot import `db.ts` | N |
| TC-TEN-18 | `withPartner` scopes everything inside it, concurrent requests do not mix, switching Partner is refused, a platform scope reaches no Partner data | N |
| TC-TEN-11 | Inside `withPartner(A)`, `select * from bookings` returns only A's rows, with no `where` | S |
| TC-TEN-12 | Inside `withPartner(A)`, inserting or moving a row to Partner B is refused | S |
| TC-TEN-13 | With no Partner set, partner tables return zero rows (fail closed) | N |
| TC-TEN-14 | The same settings key holds different values per Partner, each sees only its own | N |
| TC-TEN-19 | `afterCommit` work runs after the commit and is dropped on rollback | N |
| TC-TEN-15 | Every table with `partner_id` has an RLS policy and appears in the isolation suite (meta-test) | S |
| TC-TEN-20 | A non-superuser database user that created `app_partner` can `set role app_partner` after migration 0012 (PG16+; superusers hid this in CI) | S |
| TC-TEN-16 | The sample-data seed (`db/seed.sql`) can run twice with no error and no duplicates | N |

### F-E2E · Browser journeys (automated, `e2e/*.spec.ts`)
Run with `npm run e2e:sanity` (S, required to merge) and `npm run e2e` (all). These replace the manual run of the matching cases above; the manual plan still covers real providers (Razorpay, WhatsApp, SMS, Google) and look and feel.

| ID | Journey | Suite |
|---|---|---|
| TC-E2E-01 | Home page loads with a booking link (desktop and phone) | S |
| TC-E2E-02 | Guest books a room through the UI; confirmed booking stored with the right dates (desktop and phone) | S |
| TC-E2E-03 | `/admin` sends signed-out visitors to sign-in | S |
| TC-E2E-04 | Admin sees the overview and bookings | S |
| TC-E2E-05 | Staff sees bookings but not settings | S |
| TC-E2E-06 | A guest cannot open admin | S |
| TC-E2E-07 | Golden Tide stay page and food page load | S |
| TC-E2E-10 | Guest details are validated | N |
| TC-E2E-11 | A booked room is unavailable for overlapping dates; back-to-back is allowed | N |
| TC-E2E-12 | Three simultaneous bookings for one room: one 201, two 409 | N |
| TC-E2E-13 | Client-sent prices and totals are ignored | N |
| TC-E2E-14 | Past, reversed and over-occupancy stays are refused | N |
| TC-E2E-15 | Two rooms plus dinner for everyone: rooms, guests and meals stored | N |
| TC-E2E-16 | Guest changes meals from the private link | N |
| TC-E2E-17 | Unknown booking link is a 404 | N |
| TC-E2E-18 | Signed-in guest sees the booking on `/account` | N |
| TC-E2E-57 | Rooms of one type are one card with how many are free; Continue and Add meals are on screen once a room is chosen; two rooms and dinner booked (desktop and phone) | S |
| TC-E2E-58 | A phone set to Marathi opens in Marathi; English is one tap away and is remembered (desktop and phone) | N |
| TC-E2E-59 | A guest books and changes meals in Hindi; switching language keeps what was typed (desktop and phone) | N |
| TC-E2E-60 | English is the default for every other language | N |
| TC-E2E-20 | Staff checks in and out on the day; both audited | N |
| TC-E2E-21 | Check-in not offered before arrival | N |
| TC-E2E-22 | Cancelling frees the room | N |
| TC-E2E-23 | Desk payment clears the balance | N |
| TC-E2E-24 | Staff saves booking notes | N |
| TC-E2E-25 | Bookings list shows a booking in range | N |
| TC-E2E-26 | Admin changes a meal price: saved, shown and audited | N |
| TC-E2E-27 | Room price change applies to new bookings only | N |
| TC-E2E-28 | Staff blocked from every admin-only page | N |
| TC-E2E-29 | Every admin page renders for an admin | N |
| TC-E2E-30 | Every Partner stay page loads | N |
| TC-E2E-31 | WhatsApp tap redirects to wa.me and is counted once; bots are not counted | N |
| TC-E2E-32 | The Call buttons on a card and a listing page use the counted link; a tap redirects to `tel:` and is counted | N |
| TC-E2E-33 | Tap links are not an open redirect | N |
| TC-E2E-34 | Admin hides a Partner (stay page and tap links 404) and lists it again | N |
| TC-E2E-35 | Unknown pages 404; robots.txt served | N |
| TC-E2E-36 | Cron endpoints need the secret and run with it | N |
| TC-E2E-37 | No notification is sent or failed during E2E | N |
| TC-E2E-40 | Golden Tide owner: invite link, authenticator setup, code sign-in, `/console`, then `/admin` with settings but no Partners switch (desktop and phone) | S |
| TC-E2E-41 | Dada's Beach House owner sees only their Partner and cannot open `/admin` | S |
| TC-E2E-42 | Platform admin sees every Partner and the Partners switch | S |
| TC-E2E-43 | Fingerprint sign-in is a closed row with no nudge in the console; turn it on (this device's sensor is asked for), sign in with it alone (virtual authenticator), remove it (desktop and phone) | S |
| TC-E2E-44 | Wrong setup and sign-in codes are refused; a used link is dead; a code works only once | N |
| TC-E2E-45 | Five wrong codes pause code sign-in with a clear message | N |
| TC-E2E-46 | Setup page is noindex and no-referrer; passkey endpoints refuse non-JSON and signed-out requests | N |
| TC-E2E-47 | A signed-in account deleted mid-session is refused, with no redirect loop | N |
| TC-E2E-49 | Platform admin invites someone from `/admin/team`; they set up and sign in; Remove takes access away (desktop and phone) | S |
| TC-E2E-50 | Only platform admins open `/admin/team` | N |
| TC-E2E-51 | A business applies, saves, fixes mistakes, is asked for changes, is approved; console, passkey section, public page and WhatsApp button work (desktop and phone) | S |
| TC-E2E-56 | A Partner account lands on its console and is not shown a guest's empty bookings page; a guest still is (desktop and phone) | N |
| TC-E2E-52 | Applying needs a sign-in; reviewing needs a platform admin | N |
| TC-E2E-53 | A Partner without GST registration never shows or adds GST | N |
| TC-E2E-61 | Notification settings offer no WhatsApp; the WhatsApp reply limit cannot pass 1,000 | N |
| TC-E2E-63 | Every address in the sitemap opens, names itself as canonical and may be indexed; robots.txt points to the sitemap | N |
| TC-E2E-64 | Golden Tide and the home page carry facts for search engines; `/llms.txt` lists the stays | N |
| TC-E2E-65 | A visitor opens a guide from the home page and finds stays under it (desktop and phone) | N |
| TC-E2E-66 | A travel agent opens `/travel-agents` from the footer and finds the rooms and contact links (desktop and phone) | N |
| TC-E2E-67 | Staff see their Partner's activity for 7, 30 or 90 days; people from elsewhere are refused (desktop and phone) | N |

## Running a session
1. Pick the suite. Record the build (`git rev-parse --short HEAD`) and the mode (A/B/C).
2. Work down the cases. For each, mark pass or fail and add a note on failure.
3. Note the result next to each case (a copy of the list works).
4. File each failure as a fix. Never mark a case passing "except for…".
5. A suite passes only when **every** case in it passes.

## Planned features (cases to be written with the feature)
F-OTP, F-REF, F-INV, F-ALC, F-ACT, F-TOUR, F-ASSIST, F-CHK, F-KYC, F-REG, F-SHOP, F-SHIP, F-FOLIO, F-QRG, F-REQ, F-FDBK, F-PERK, F-CHN, F-FLG, F-BILL, and the Discover Tarkarli features in [roadmap](roadmap.md). For each, write the cases first (see [testing.md](testing.md)). These Partner cases wait for more than one bookable Partner (plan 03) and feature flags:

| ID | Case | Suite |
|---|---|---|
| TC-TEN-04 | Disabling a feature for a Partner hides its pages, nav and API (404/403) | N |
| TC-TEN-05 | Unknown host shows a neutral "site not found" page | N |
| TC-TEN-06 | Settings, theme and copy changes at Partner A never appear at Partner B | R |
