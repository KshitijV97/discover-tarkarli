# 15 · Journey analytics: where visitors drop off

> **Status: Draft (future PRD).** Depends on: nothing for S1 to S3; S4 is admin-only until plan 02. Feature id: **F-JNY**. Builds on the `usage_events` pattern from [plan 13](13-enquiry-tracking.md). Decision and rejected options: ADR 025. Glossary: Owner, Partner, Listing, Traveller.

## Problem
We know a booking was made or a WhatsApp button was tapped, but not **where the others gave up**. Did they leave on the landing page, the dates step, the meals step, or at payment? Without that, every improvement is a guess. It has to cost nothing and keep the promise to visitors that nothing personal is stored.

## Users and stories
- As the **Owner**, I pick a journey and see, step by step, how many visitors reached each step and how many stopped there, per day and in total.
- As a **Partner manager** (later, with plan 02), I see the same for my own listing and Partner site only.
- As a **visitor**, nothing changes for me, and no cookie banner, account or personal data is involved.

## Journeys and steps
Step names below follow the pages as they exist today. **Confirm each against the real flow in S1**; the list lives in one pure catalog file so adding a step is one line.

| Journey | Steps, in order |
|---|---|
| `browse` | `landing_viewed` → `stay_card_seen` → `stay_page_opened` → `whatsapp_tapped` (the tap itself is already counted by plan 13) |
| `booking` | `book_opened` → `dates_chosen` → `rooms_chosen` → `meals_set` → `guest_details_filled` → `booking_created` → `payment_opened` → `deposit_paid` |
| `manage` | `manage_opened` → `meals_changed` → `balance_paid` |

A **drop** is the last step a visitor reached in a journey with no later step inside the journey window (default 30 minutes of inactivity, computed in SQL, never stored).

## Proposal
**Own tables, behind one function.** Code calls `track(journey, step)`. Today it writes to Postgres; the function is the only place to change if a hosted tool is ever added (ADR 025).

**Event** (`journey_events`): `partner_id`, `journey`, `step`, `visitor_id`, `occurred_at`, plus a coarse `device` (`mobile` | `desktop`). No IP, user agent, booking id, name, phone or email.

**Visitor id.** A random id made in the browser and kept in `sessionStorage` (one tab session, no cookie, not derived from IP or user agent, not shared across tabs or days). It only lets steps of one visit be joined. If the visitor blocks scripts or clears storage, they simply aren't counted.

**Two sources of events.**
- **Server-side** (reliable, no browser needed): `booking_created`, `deposit_paid`, `balance_paid`. Written in the same request as the action, after the DB commit, like `notify()`: **never throws, never blocks**.
- **Browser** (best effort): all view and form steps, sent with `navigator.sendBeacon` to `POST /api/track`, so a closing page still delivers. The endpoint validates with zod against the step catalog, drops bots and HEAD, rate-limits per IP, and answers 204 either way.

**Counting rules.** The same visitor, journey and step within one visit counts once (unique `(visitor_id, journey, step)` per day). Steps may arrive out of order or be skipped (back button, deep links); the funnel counts a visitor at a step if the step event exists, and shows "reached step N" and "reached N but not N+1".

**Privacy.** Aggregates per Partner. The id is random and per-tab, so it is not a persistent identifier, and nothing in a row identifies a person. Raw events are kept **90 days**; a daily roll-up (`journey_daily`, per journey, step, day, device) is kept longer. Confirm with the CA/lawyer together with plan 13's privacy question before go-live.

**Owner view** (`/admin/journeys`): choose a journey and a period (7, 30, 90 days). A funnel of bars with count, % of the first step and % lost since the previous step, split by device. Plain words ("reached", "stopped here"), mobile first. Partner view arrives with plan 02.

## Safety and abuse
- `/api/track` accepts only catalog steps and a visitor id of the right shape; anything else is a 400 with nothing stored.
- Per-IP rate limit, so a script can't fill the table or skew a funnel; a daily row cap per Partner as a backstop.
- A Partner sees only its own events (row-level security from plan 01; the isolation suite covers `journey_events` and `journey_daily`).
- If tracking is down or blocked, the site works exactly as before. Counts can undercount; the page says "tracked visits".

## Slices
| Slice | What | Depends |
|---|---|---|
| S1 | Step catalog (pure), `journey_events` migration, `track()` server function, `POST /api/track`, bot, dedupe and rate-limit rules | none |
| S2 | Server-side steps: `booking_created`, `deposit_paid`, `balance_paid` | S1 |
| S3 | Browser beacon (`sessionStorage` id) and the browse and booking steps | S1 |
| S4 | `journey_daily` roll-up and 90-day retention in the daily cron; Owner funnel page | S2, S3 |
| S5 | Partner view of its own funnel | S4, plan 02 |
| S6 | Only if needed: an adapter that also forwards events to a hosted tool (for example PostHog) | S1 |

## Test cases (to write with each slice)
| TC | Case | Level |
|---|---|---|
| TC-JNY-01 | The step catalog is ordered, has no duplicates, and every journey starts at a view step | unit |
| TC-JNY-02 | `/api/track` stores a valid event and rejects unknown journeys, steps or malformed visitor ids, storing nothing | int |
| TC-JNY-03 | The same visitor, journey and step counts once per day; a different visitor counts separately | int |
| TC-JNY-04 | Bots and HEAD requests are not counted; the endpoint always answers fast and never errors to the browser | unit + int |
| TC-JNY-05 | A failing event write never fails or slows a booking, payment or page | int |
| TC-JNY-06 | `journey_events` has no column for an IP, user agent, booking id or personal data, and a stored row contains none | int |
| TC-JNY-07 | A booking, a deposit payment and a balance payment each record exactly one server-side step, even when `recordPayment()` runs twice | int |
| TC-JNY-08 | The funnel query returns reached and stopped counts that match a hand-built set of events, including skipped and out-of-order steps | int |
| TC-JNY-09 | The roll-up rebuilt from raw events is identical, and raw events older than 90 days are removed while roll-ups stay | int |
| TC-JNY-10 | A Partner sees only its own journey data; the Owner view sums across Partners | int |
| TC-JNY-11 | With scripts blocked, the site and booking flow work normally | manual |
| TC-JNY-12 | At 375 px the funnel page is readable with 44 px touch targets | manual |

## Open questions
1. Is a per-tab random id acceptable without a consent banner? Default: yes, pending the CA's view (same question as plan 13).
2. Is 90 days of raw events right? Default: yes.
3. Journey window of 30 minutes of inactivity? Default: yes.
4. Should server-side booking steps carry the booking reference so a drop can be traced to a guest? Default: **no**; that would make the data personal.
5. Do we need session replay or heatmaps? Default: no; if yes later, S6 forwards events to a hosted free tier.

## Done when
S1 to S4 are `done` and F-JNY shows Built.
