# Plan 18: Room sync with travel portals

Keeps each room's free nights the same on discovertarkarli.com and on Airbnb, Booking.com, Agoda, MakeMyTrip and Goibibo, for **every** Partner that rents rooms, not only Golden Tide Retreat. Why it is built this way: ADR 042 in [decisions.md](../decisions.md). Slice states live in the [roadmap](../roadmap.md#plan-18-room-sync), nowhere else.

The code that is easy to get wrong is already written and tested, in **[18-room-sync-code.md](18-room-sync-code.md)**. Copy it from there; do not write your own version.

**Contents:** [What was decided](#what-was-decided) · [What each portal allows](#what-each-portal-allows) · [How it works](#how-it-works) · [Rules that must hold](#rules-that-must-hold) · [How to run a slice](#how-to-run-a-slice) · [Free part, S1 to S8](#s1-the-room-calendar-in-the-database) · [Paid part, S9 to S12](#paid-part-the-channel-manager) · [Open questions](#open-questions)

## What was decided
The owner answered these on 2026-12-30.

| Question | Answer | What it means here |
|---|---|---|
| Which Partners? | A calendar for every stay | Any Partner of type `stay` gets a calendar in `/console`, even if guests cannot book it online. Its listing stays enquiry-only, so the tax question O-1 does not block this plan |
| Paid portals? | Free first, paid later | S1 to S8 use free calendar links. MakeMyTrip and Goibibo need a paid channel manager: S9 to S12 wait until a vendor confirms in writing (O-24) |
| Who pays? | Each Partner, for itself | A Partner without a paid account keeps the free links |
| Which rooms go on portals? | All rooms sell everywhere, portal rooms last | The site gives guests a room that is not on a portal first. If a room is sold twice, staff are told |
| Who sets it up? | The Partner, or us | Step-by-step screens that work on a phone. Platform admins can do every step for a Partner and see every Partner's sync |

**Not in this plan:** prices, photos and descriptions on portals; guest names or payments from portals; online booking for other Partners (plan 03 S3); replying to portal messages.

## What each portal allows
A **calendar link** (iCal) is a private web address that lists taken dates. Each side reads the other's link from time to time.

| Portal | Free calendar link | Reads our link | How sure we are |
|---|---|---|---|
| Airbnb | Yes, one listing per room | About every 3 hours, or when the host presses refresh | Timing is from Airbnb's help pages. The words in the file ("Reserved", "Airbnb (Not available)") are from other developers |
| Booking.com | Yes, for some properties | Reported as 30 minutes to several hours | Its words are the same for guests and closed dates. Reported to change ids daily, and to repeat dates it read from others |
| Agoda | Only for a room type with exactly one room | 20 minutes, according to Agoda Homes help | Reported to refuse an address containing `?` |
| MakeMyTrip, Goibibo | None we could confirm | – | Need a channel manager with a direct connection |
| Google Hotels, Expedia, others | Not checked | – | Possible later through the channel manager |

Several portal pages could not be opened while this was written, so anything marked "reported" is unproven until **O-23**: the owner saves real files from Golden Tide's own portal accounts. S1 to S7 can be built before that. S8, real use, cannot start without it.

**What free links cannot do:** they are not instant. A guest can book the same room on a portal in the minutes or hours before it reads our link. "Portal rooms last" makes this rarer and the alert makes it visible, but only the paid part comes close to removing it. Say this to every Partner who connects.

## How it works
```mermaid
flowchart LR
  G[Guest books on our site] --> DB[(Room calendar)]
  H[Phone or agent booking: person blocks dates in the console] --> DB
  DB -->|"our link, one per room and portal"| P[Airbnb, Booking.com, Agoda]
  P -->|"their link, read every 15 minutes"| S[Sync run]
  S --> DB
  S -->|room sold twice, or sync stopped| A[Alert to the Partner]
  DB --> F[Free rooms on our site]
```

- **`room_blocks`** holds nights taken without a booking on our site: `manual` (a person blocked them) or `portal` (a portal reported them). Bookings stay where they are, in `booking_rooms`.
- **`calendar_connections`** links one room to one portal: our address for the portal (`export_token`) and the portal's address for us (`import_url`).
- **A booking can never take a blocked night.** A database trigger refuses it with the error code the app already turns into "just booked" (409). A lock per room makes a booking and a block made in the same instant wait for each other.
- **A portal's stay is always stored,** even over one of our bookings, because it already happened. That overlap is a **clash**. It is worked out from the calendar each time it is shown and never stored, so it is gone once either side is cancelled.

**Reading a portal's link**, every 15 minutes, for all Partners:
1. Take the links whose turn it is, oldest first. Two runs at once never take the same one.
2. Download, with no database transaction open. Only the portal's own hosts are contacted, also after a redirect.
3. Any doubt about the file (an error, a sign-in page, a file cut short, one unreadable date) means: change nothing, note the failure, try again next time.
4. Compare the stays with what we hold: add new ones, follow changed dates. Free a room only when a stay is missing from **two good files in a row**.

**Avoiding the loop.** Portals may send our own dates back to us. If we treated those as new stays, a cancelled booking would stay blocked for ever: we tell Booking.com, it tells us, we tell it again.
- Our link for a portal never contains that portal's own stays.
- Events with our own id (`…@discovertarkarli.com`) are dropped.
- Where a portal uses the same words for guests and closed dates, an event that covers **only nights we already know are taken** is stored as `check`. It keeps the nights blocked but is never sent to any portal, so it disappears by itself after the original is cancelled. A person can answer "guest" (`stay`) or "only a repeat" (`ignored`).

## Rules that must hold
Break one of these and rooms get sold twice, or guests' details leak. Each has a test in the code file.

1. A failed, empty-looking or strange download never frees a room.
2. Our link shows dates only. No guest name, phone, booking reference or reason.
3. Links are secrets: never in a log, an error message, the audit log, a test file or a pull request. **The repo is public.**
4. No network call while a database transaction is open.
5. Only the hosts in `PORTAL_RULES` are ever contacted. Never add a "custom link" box.
6. Never send a portal its own stays, and never send `check` rows to anyone.
7. Every console page and action checks the person **for that Partner**, on the server, every time.
8. Do not use `roleAt()` to decide who may open a Partner's calendar. A person in `STAFF_EMAILS` gets "staff" from it at **every** Partner. Use `requirePartnerMember`, which S3 corrects.
9. The calendar shows booking references, never guests' names, because platform admins see it too (support sessions are plan 02 S5).
10. Tests never contact a real portal.

## How to run a slice
For the person: merge this plan first. Then, for each slice in order, open OpenCode in an up-to-date `main` and paste this with the number filled in. Start a new chat for each slice. Merge its pull request before starting the next.

```text
Build slice S<N> of docs/plans/18-room-sync.md, and only that slice.

1. Read AGENTS.md, docs/MANIFEST.md, then docs/plans/18-room-sync.md from the top to "How to run a slice", then the section for S<N>. Read each file the slice lists before you change it.
2. Create the branch named in the slice from an up-to-date main.
3. Copy the listed blocks from docs/plans/18-room-sync-code.md exactly. Apply the ones marked "Edit" with git apply. Do not rewrite, shorten or improve them. If one does not apply because main has moved on, make the same change by hand and say so.
4. Write the rest of the slice. Follow the existing files it names as patterns.
5. Update the docs the slice lists.
6. Run every command under "Checks for every slice" and fix what fails. Never skip, delete or weaken a test to make it pass.
7. Commit in plain English with no AI attribution lines, push the branch and open a draft pull request using .github/pull_request_template.md.

Stop and ask me instead of guessing if: a listed file or function does not exist, a test that passed before now fails and the cause is not in your change, you need a password, key, account or real portal link, or the plan contradicts the code. Do not merge. Do not start the next slice. Do not touch production.
```

**Checks for every slice**
```bash
npm run typecheck && npm run lint && npm test
```
```bash
npm run test:integration
```
```bash
npm run e2e:sanity
```
```bash
npm run build && ./scripts/verify-docs.sh
```
The integration tests start their own database, which refuses to run as the `root` user. If you are root (some containers), point `TEST_DATABASE_URL`, and `E2E_DATABASE_URL` for browser tests, at a throwaway local Postgres 16.

**Every slice also:** sets its state in the roadmap; adds its test ids to [manual-test-plan.md](../manual-test-plan.md) under a heading `F-CHN · Room sync` (create it in S1 and take F-CHN out of the "Planned features" list); updates the manifest when it adds a file no existing row covers.

| Slice | Gives | Needs | Size |
|---|---|---|---|
| S1 | The room calendar in the database; blocked nights cannot be booked | – | Small |
| S2 | Reading and comparing calendar files (no database) | – | Small |
| S3 | Server functions for blocks, rooms and links; portal rooms sold last | S1, S2 | Medium |
| S4 | The calendar page: see, block and free dates | S3 | Medium |
| S5 | Our links for portals, and the 15-minute sync | S3 | Medium |
| S6 | Screens to connect a portal | S4, S5 | Medium |
| S7 | Alerts, clashes and the platform's sync page | S6 | Medium |
| S8 | Golden Tide live, then one more Partner | S7, O-11, O-23 | Owner |
| S9 to S12 | Channel manager: MakeMyTrip, Goibibo and faster sync | O-24 | Blocked |

S1 to S4 are useful alone: phone and agent bookings can be blocked from a phone, which is half of issue [#85](https://github.com/KshitijV97/discover-tarkarli/issues/85).

---

## S1: The room calendar in the database
**Branch** `feat/plan-18-s1-room-calendar`

**Copy from the code file**
- `db/migrations/0021_room_calendar.sql`. If `0021` is taken by then, use the next free number. The same goes for test ids: check that a `TC-E2E` number is still free.
- `src/lib/server/rooms-repo.ts`, the S1 edit: search and the calendar count blocked rooms as taken.
- `src/test/integration/harness.ts` and `src/test/integration/isolation.int.test.ts` edits.
- `src/lib/server/room-blocks.int.test.ts`

**Write yourself:** nothing. `createBooking`, `changeBookingStay` and `recordPayment` already handle error `23P01`; read them to confirm, and leave them alone.

**Tests:** TC-CHN-30 to 35, and TC-TEN-01 and TC-TEN-15 for the two new tables.

**Docs:** [data-model.md](../data-model.md) (both tables, the lock, the two triggers, the relations diagram), [booking-rules.md](../booking-rules.md) (a blocked night cannot be booked).

**Done when** all checks pass and Golden Tide behaves exactly as before, because both tables are empty.

**Stop if** an existing booking or payment test fails. The triggers passed all of them when this plan was written.

## S2: Reading and comparing calendar files
**Branch** `feat/plan-18-s2-calendar-files`

**Copy from the code file**
- `src/lib/calendar/ical.ts`: reads a portal's file, writes ours.
- `src/lib/calendar/portals.ts`: each portal's hosts, and how to tell a guest from closed dates.
- `src/lib/calendar/reconcile.ts`: what changed since last time.
- `src/lib/calendar/calendar.test.ts`

**Write yourself:** nothing. No library is added: we need a small part of the format, and must refuse a doubtful file where a general library would skip the bad part.

**Tests:** TC-CHN-01 to 15.

**Docs:** [architecture.md](../architecture.md): the module map, the list of pure modules, and an extension point "A travel portal with calendar links: add it to `PORTAL_RULES` and to the `portal` check in a new migration". Add `lib/calendar/{ical,portals,reconcile}.ts` to the "Pure core" rule in [AGENTS.md](../../AGENTS.md). Add `src/lib/calendar/` to the manifest row for booking-rules.md.

**Done when** the checks pass and `src/lib/calendar/` imports nothing from `src/lib/server`.

## S3: Server functions for blocks, rooms and links
**Branch** `feat/plan-18-s3-calendar-repo`

**Copy from the code file**
- `src/lib/server/calendar-repo.ts` and `src/lib/server/calendar-repo.int.test.ts`
- `src/lib/booking/room-types.ts` and the S3 edit of `src/lib/server/rooms-repo.ts`: rooms on a portal are given out last. The order guests see is unchanged.
- `src/lib/auth/access.ts`, `src/lib/auth/access.test.ts` and `src/lib/server/session.ts`: `worksAt`, used by the existing `requirePartnerMember`. Today that check lets a person in `STAFF_EMAILS` into **every** Partner's console pages; this closes that for the calendar and for the activity page.

**Write yourself**
- In `src/lib/server/platform-partners-repo.ts`: let the existing `getPartnerBySlug` also return `partnerType`, with a test in `platform-partners-repo.int.test.ts` for a known and an unknown slug.

**Tests:** TC-CHN-20, 21 and 40 to 45.

**Docs:** [booking-rules.md](../booking-rules.md) (which room a guest gets), [auth.md](../auth.md) (who may open a calendar), [admin.md](../admin.md) code map.

**Good to know:** every function in `calendar-repo.ts` works for the current Partner. From the console always call it inside `withPartner(partner.id, () => …)`; without that it would act on Golden Tide.

## S4: The calendar page
**Branch** `feat/plan-18-s4-calendar-page`

A person sees which rooms are taken and blocks dates in a few taps.

**Pattern to follow:** `src/app/console/[slug]/activity/page.tsx` for the page and its access check, `src/app/console/[slug]/listing/` for `actions.ts` and the form.

**New files**
| File | Does |
|---|---|
| `src/app/console/[slug]/calendar/page.tsx` | Loads the Partner with `getPartnerBySlug`, checks `requirePartnerMember(partner?.id ?? null, …)`, then 404 if there is no Partner or its type is not `stay`. Loads rooms and `listCalendar(from, from + 60 days)` inside **one** `withPartner` |
| `src/app/console/[slug]/calendar/actions.ts` | `blockDatesAction`, `freeDatesAction`, `addRoomAction` |
| `src/app/console/[slug]/calendar/BlockDatesForm.tsx` | Client form |
| `src/lib/calendar/view.ts` and `src/lib/calendar/view.test.ts` | Pure: groups entries by room, and the text for each |

**Page, top to bottom, at 375 px**
1. "← Console", then the heading "Room calendar" and the Partner's name.
2. **Block dates** form: Room · First night · Check-out · Reason (Phone booking, Travel agent, Repairs, Own use, Other) · Note. Under the note: "Do not write guests' names or phone numbers here." Button: "Block these dates".
3. One card per room: its name, then taken dates in order, or "Free for the next 60 days". Links "Earlier" and "Later" move by 60 days with `?from=YYYY-MM-DD`; check it with `isISODate` and fall back to today.
4. **Add a room**: name only, shown to owners and platform admins. For the Partner this site serves (`resolvePartner()`), show a link to `/admin/rooms` instead, because those rooms need a price.

**Text for one entry**
| Entry | Shows | Button |
|---|---|---|
| booking | "12 → 14 Feb · Booked here · GT-ABC123"; links to `/admin/bookings/<id>` only for the served Partner | – |
| manual | "12 → 14 Feb · Phone booking" and the note | "Free these dates", with a confirm step |
| portal, `stay` | "12 → 14 Feb · Booking on Airbnb" | – (cancel it on Airbnb) |
| portal, `check` | "12 → 14 Feb · Airbnb shows this as taken" | Added in S7 |
| portal, `ignored` | Hidden | – |

**Each action, in this order:** read the slug → `getPartnerBySlug` → `requirePartnerMember` (`requirePartnerOwner` for adding a room) → check the input with zod → `withPartner(partner.id, …)` → turn a `CalendarError` into its message, throw anything else → `revalidatePath` for the page. Work out today with `todayInTz(settings.property.timezone)` from `getSettings()` inside `withPartner`.

**Also:** a "Calendar" button on each stay's card in `src/app/console/page.tsx`, for owners, staff and platform admins.

**Tests**
| ID | Case |
|---|---|
| TC-CHN-60 (unit) | `view.ts`: grouping, the text for each entry, a stay that began before the window, `ignored` hidden |
| TC-E2E-70 `@sanity @mobile` | Golden Tide's owner blocks a room for two nights on a phone; `/book` no longer offers it for those nights; freeing it brings it back |
| TC-E2E-71 | Dada's owner adds a room and blocks dates; opening Golden Tide's calendar is refused. A person in `STAFF_EMAILS` is refused at Dada's |

**Docs:** admin.md (console table), user-guide.md (Partner owners, staff), user-journeys.md (one diagram), functional.md (feature index), roadmap "Built".

**Done when** blocking dates takes four taps plus the two dates, every target is at least 44 px and nothing scrolls sideways at 375 px.

## S5: Our links for portals, and the sync
**Branch** `feat/plan-18-s5-sync`

**Copy from the code file**
- `src/lib/server/platform-calendar-repo.ts`, `src/lib/server/calendar-fetch.ts`, `src/lib/server/calendar-sync.ts`
- `src/app/api/calendar/[file]/route.ts`, `src/app/api/cron/calendars/route.ts`
- `src/lib/server/calendar-fetch.test.ts`, `src/lib/server/calendar-sync.int.test.ts`, `e2e/calendar.spec.ts` (in S4 you may have created this file: add the test to it)

**Write yourself**
1. `scripts/run-daily.mjs`: call `process.env.CRON_PATH ?? "/api/cron/daily"` instead of the fixed path, and print the path in the log line.
2. `infra/gcp/main.tf`: a third entry in the `job` map, `calendars`, with the same script and secret as `daily` and `CRON_PATH = "/api/cron/calendars"` added to its `env`. Add a **new** `google_cloud_run_v2_job_iam_member` and a **new** `google_cloud_scheduler_job`, both named `calendars`, copied from the `daily` ones, with `schedule = "*/15 * * * *"` and `retry_count = 0`. Do not turn the `daily` ones into a loop: that would delete and recreate them.
3. `.github/workflows/ci.yml`: update the `calendars` job's image next to `daily`. The job does not exist until the owner applies the infrastructure, so the step must not fail the deploy before then: `if gcloud run jobs describe calendars --region "$REGION" >/dev/null 2>&1; then gcloud run jobs update calendars …; fi`.

**Tests:** TC-CHN-16 to 19, 50 to 56, TC-E2E-72.

**Docs:** api.md (both addresses), architecture.md (the sync flow; nothing on the network inside a transaction), configuration.md (`CRON_PATH`), deployment.md (the new job), runbook.md, new section **"Portal sync stopped"**: how to see it, how to run it by hand, and how to stop all syncing:
```bash
gcloud scheduler jobs pause calendars --location asia-south1
```

**Owner, after merging:** apply `infra/gcp` as [deployment.md](../deployment.md) describes. An agent prepares the plan output; only the owner applies it.

**Cost:** no new service. One more Cloud Scheduler job (the first three on a billing account are free, then $0.10 a month) and 96 short Cloud Run job starts a day. That should fit the free allowance, but this was **not verified**: look at the bill after the first week, and use `*/30` if it shows up.

**Good to know:** the run stops starting new downloads after 35 seconds, because Cloud Run cuts a request off at 60. The rest go first in the next run.

## S6: Screens to connect a portal
**Branch** `feat/plan-18-s6-connect`

**New files** under `src/app/console/[slug]/portals/`: `page.tsx`, `actions.ts`, `ConnectPortal.tsx` (client). Pure text and state in `src/lib/calendar/connection-state.ts` with a test. Owners and platform admins only: `requirePartnerOwner`.

**Page**
1. Heading "Travel portals", and always this note: "Portals check our calendar every few hours, not at once. The same room can still be sold twice in between. We will tell you if that happens."
2. One card per room, with one row per linked portal: its state (table below), when we last read it, and when it last read ours.
3. "Link a portal": choose Airbnb, Booking.com or Agoda, then follow the three steps.
4. "MakeMyTrip and Goibibo: coming later. Block those dates by hand on the calendar for now."

**The three steps** (each shows a tick when done, and the page can be left and reopened at any step)
1. **Give the portal our link.** Shows `<site>/api/calendar/<exportToken>.ics` with a Copy button, and where to paste it.
2. **Give us the portal's link.** A box and "Save". The messages come from `setImportUrl`.
3. **Check it works.** "Check now" runs `syncOne` for this link and shows how many stays it found, or why it failed. Allow it once a minute per link, by comparing `last_attempt_at`. Export what you need from `platform-calendar-repo.ts`: a `claimConnection(id, partnerId, now)` that takes the link in the same way as `claimDueConnections`, so it cannot run twice at once.

**Where to find it on each portal.** Portals move their menus, so the owner confirms these words in O-23 before S8.
| Portal | Paste our link | Copy their link |
|---|---|---|
| Airbnb | Calendar → Availability → Connect calendars | Same screen, "Airbnb calendar link" |
| Booking.com | Extranet → Rates & Availability → Sync calendars | Same screen, export; choose **bookings only** if it asks |
| Agoda | Calendar → Calendar Sync → Import | Same screen, Export |

**State of a link** (pure, in this order; first match wins)
| State | When |
|---|---|
| "Paste the portal's link to finish" | No `importUrl` |
| "Not read yet" | No `lastSuccessAt` and no failures |
| "Not working since …" and the reason | No success for 6 hours |
| "Working, but the portal has not read our link yet" | No `lastReadAt` |
| "Working" | Otherwise |

**Disconnect** asks: "Keep the dates it blocked" (default) or "Free them". Remind them to remove our link on the portal too.

**Text for a new link:** Airbnb needs one listing per room. "Do not link one portal listing to several rooms."

**Tests:** TC-CHN-61 (unit) every state and its order; TC-CHN-62 (integration) "Check now" twice at once reads once, and one Partner cannot check another's link; TC-E2E-73 `@mobile` an owner links Airbnb, copies our link, pastes a wrong one and sees why, pastes a right one, then disconnects. **The browser test must not press "Check now" and must not call the cron address after pasting a link:** both would contact the real Airbnb. Tests can run side by side, so also remove the last two lines of TC-E2E-72 (the call to the cron address with the secret) in this slice; keep the check that it refuses callers without it.

**Docs:** user-guide.md (one short list of steps per portal), admin.md, user-journeys.md.

## S7: Alerts, clashes and the platform's sync page
**Branch** `feat/plan-18-s7-alerts`

**1. Three alerts.** Add them as [notifications.md](../notifications.md#adding-an-event) describes, to the operator audience, by Telegram and email. Force their routes the way `ALLOWANCE_ROUTE` does, or Golden Tide's saved routes would silence them. Let `channelsFor` in `notifications-form.ts` offer email for them, since they hold no guest details.

| Event | Sent when | Dedupe key | Text |
|---|---|---|---|
| `calendar.clash` | `listClashes` returns it | `calendar.clash:<blockId>:<otherId>:<from>:<to>` | "🚨 {{room}} is sold twice, {{from}} → {{to}}. {{portal}} and {{other}}. Move or cancel one of them today: {{url}}" |
| `calendar.check` | A `check` row exists | `calendar.check:<blockId>` | "❓ {{portal}} shows {{room}} as taken, {{from}} → {{to}}, and so do we. If it is a second guest, tell us here: {{url}}" |
| `calendar.stopped` | No success for 6 hours | `calendar.stopped:<connectionId>:<last success or created time>` | "⚠️ We cannot read the {{portal}} calendar for {{room}} since {{since}}: {{reason}}. New bookings there are not blocked here. {{url}}" |

`{{other}}` is "a booking here (GT-…)", "dates blocked by hand" or the other portal's name.

**2. Send them** from a new `src/lib/server/calendar-alerts.ts`: `alertCalendars(now)`, called by the cron route after `syncCalendars`. It finds Partners that have a live link or a live portal stay (one query in `platform-calendar-repo.ts`), then for each one, inside `withPartner`: clashes, checks, stopped links, then `retryNotifications()`, because the daily job retries only Golden Tide's. One Partner failing must not stop the next.

**3. Someone must receive them.** A new Partner has no alert address, so its alerts would go nowhere. When S6's page is opened for a Partner with no operator recipient and no `property.email`, ask first: "Which email should we tell if a room is sold twice?" and save it to that Partner's `notifications.recipients.operator.email` with `saveNotificationSettings`. Do not send another Partner's alerts to Golden Tide's staff. Email needs O-10; until then the page says "We cannot email you yet. Open this page once a day."

**4. On the calendar page:** clashes at the top in a box that stands out, with what to do; for each `check` row the question "Is this a different guest?" with **"Yes, another guest"** (`answerCheck(id, true)`, which makes it a clash) and **"No, only a repeat"** (`answerCheck(id, false)`).

**5. `/admin/calendars`**, platform admins only (`requirePlatformAdmin`, `platformOnly` in the menu): every Partner with links, its number of clashes, checks and links that are not working, the oldest success, and a link to its console page. Problems first. No guest details.

**Tests:** TC-CHN-70 one clash alerts once, however often the run repeats; TC-CHN-71 a changed clash alerts again; TC-CHN-72 stopped after 6 hours, again only after it worked in between; TC-CHN-73 Partner #2's alert never reaches Partner #1's recipients; TC-CHN-74 saved routes from before this change do not silence the alerts; TC-CHN-75 answering "another guest" makes a clash; TC-E2E-74 `@sanity` a clash put in the database shows on the calendar page and on `/admin/calendars`, and disappears when the booking is cancelled.

**Docs:** notifications.md (events table), user-guide.md ("A room was sold twice": call the guest who booked last, offer another room, cancel on the portal if you must, because portals may charge a penalty), runbook.md, admin.md, functional.md.

## S8: Go live
No code, unless something real differs from this plan. The owner does this with an agent beside them.

**Before:** S1 to S7 merged and running; O-23 done; alerts arrive (O-11 for Golden Tide, O-10 for others).

1. **Compare the saved files with the code** (O-23). Replace the guessed words with what the files really say. Put a **made-up** copy with the same structure into `calendar.test.ts`; never commit a real file or link.
   - If Booking.com or Agoda proves **not** to repeat dates it read from us, give it `isReservation: () => true` in `PORTAL_RULES`. Its stays are then never "check", and a real clash is reported as one.
2. **One Golden Tide room, one portal, two weeks.** Pick a room that is easy to move a guest out of. Test in both directions with dates far ahead: block a night here and see it closed on the portal; close or book a night there and see it blocked here; undo both and see both free again. Write down how long each took.
3. Check Cloudflare does not refuse the portal: "last read ours" must fill in by itself, without "Check now".
4. Then the other rooms, then the next portal.
5. **Then one more Partner,** with the owner watching the first setup.

**Go back:** disconnect the link in the console and remove our link on the portal. To stop everything, pause the schedule (S5). Blocked dates stay until someone frees them.

**Good enough to offer to every stay when,** over four weeks: no clash went unnoticed, no room was freed by mistake, and no link was stopped for more than a day without someone knowing.

---

## Paid part: the channel manager
**Blocked: O-24.** Do not start any of S9 to S12 until the owner has the answers in writing. They are designed here so that the free part does not have to change.

A channel manager is a paid service that is directly connected to the portals. We tell it how many rooms of a type are free; it tells every portal within minutes and sends us new bookings. It is the only way found to connect MakeMyTrip and Goibibo.

**First candidate: Channex.** Its documentation lists one connection for MakeMyTrip and Goibibo together, besides Airbnb, Booking.com, Agoda and others, and has a test system. It needs the Partner's own MakeMyTrip contract. Everything below comes from its public documentation as found through search, so check each point against the live documentation in S9.

| Topic | What its documentation says |
|---|---|
| Test system | `https://staging.channex.io/api/v1`, key in the `user-api-key` header |
| Send free rooms | `POST /availability` with `values: [{ property_id, room_type_id, date_from, date_to, availability }]`; many ranges in one call |
| Limits | 10 availability calls a minute per property; `429` with `Retry-After`. Stricter limits were announced for December 2026 |
| New bookings | `GET /booking_revisions/feed`, then `POST /booking_revisions/<id>/ack`. Status is `new`, `modified` or `cancelled` |
| Not confirmed in time | A warning after 30 minutes. What happens later is unclear |
| Webhooks | `booking_new` and others carry an id only, so the feed must still be read |
| Going live | A certification of our integration. Its steps are **unverified** |

**Ask any vendor, in writing (O-24)**
1. Is the connection to MakeMyTrip, Goibibo, Airbnb and Booking.com direct, not through calendar links?
2. Can our own site send free rooms and receive bookings through an API, and is that in the price?
3. Can each Partner have its own account, bill and key, or must the Platform hold one account? The owner wants each Partner to pay its own.
4. What is the total for a year for 6 rooms, with set-up and GST? What does certification take?

### Design
- **Interface first.** `src/lib/channels/index.ts` with a fake for tests, like payments:
  ```ts
  export interface ChannelManager {
    /** Free rooms of one type, for ranges of nights [from, to). Safe to repeat. */
    pushAvailability(propertyId: string, values: { roomTypeId: string; from: ISODate; to: ISODate; free: number }[]): Promise<void>;
    /** Bookings not confirmed yet, oldest first. */
    pullRevisions(): Promise<ChannelRevision[]>;
    /** Only after the revision is saved and committed. */
    acknowledge(revisionId: string): Promise<void>;
  }
  export interface ChannelRevision {
    id: string; bookingId: string; status: "new" | "modified" | "cancelled"; portal: string;
    rooms: { roomTypeId: string; checkIn: ISODate; checkOut: ISODate }[];
  }
  ```
- **Sending:** each run works out free rooms per type and night for the next 365 days, compares it with what was last sent successfully, and sends only the differences, joined into ranges. No queue to lose, and a missed run repairs itself.
- **Receiving:** save the stay, commit, then acknowledge. A repeated or older revision changes nothing. A stay for a room type gets a free room of that type; if none is free, it is stored anyway and shows as a clash.
- **Stays are stored in `room_blocks`,** like those from links, so availability, clashes and alerts work unchanged. No guest details are saved: staff see the guest in the channel manager.
- **One source per room and portal.** A room linked to Airbnb through the channel manager cannot also have an Airbnb calendar link.
- **Keys** are sealed with `sealSecret` (`src/lib/auth/secret-box.ts`), one per Partner, and shown to nobody again.

### Slices
| Slice | Gives | Main tests |
|---|---|---|
| **S9** Check and connect | On the vendor's test system: confirm every row above, then the interface, the fake and the real client, with timeouts and `429` handling. No database | Client against recorded, made-up answers; limits respected |
| **S10** Send free rooms | Tables for the account and the room-type mapping (both in the isolation suite); send differences on the 15-minute run | Differences only; a failed send is sent again; two Partners stay apart |
| **S11** Receive bookings | Read the feed on every run; save, then acknowledge | Crash between saving and acknowledging loses nothing; repeats and old revisions ignored; no free room makes a clash |
| **S12** Set-up screens and going live | Key, mapping and state in the console; webhook to read the feed at once; send right after a booking commits; certification; Golden Tide first, then others | Owner journey on a phone; one source per room and portal |

Write each of these out as fully as S1 to S7 **after** S9 has shown how the vendor really behaves.

## Open questions
The default is used if nobody answers.

| Question | Default |
|---|---|
| Which Golden Tide rooms go on portals first? | One Standard room for the two-week test, then all six |
| Who sees blocked dates and notes at a Partner? | Its owner and staff, and platform admins |
| How long are freed dates kept? | Always. They hold no guest details |
| When is a link "not working"? | After 6 hours without a good read |
| Should a room freed on a portal be free here sooner than after two good reads? | No. 15 to 30 minutes of delay is safer than freeing a room by mistake |
