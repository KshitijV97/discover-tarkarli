# 13 · WhatsApp and call tap tracking, shown to Partner admins

> **Status: In progress (S1 built; S2 onward is Draft).** Depends on: nothing for S1 and S2 (listings already carry `partner_id`); S3 needs plan 02 (Partner console and roles). Feature id: **F-ENQ**. Extends plan 03 S4 and S5 (the `enquiry_click` meter and Usage dashboards). Glossary: Enquiry, Usage, Listing, Partner manager.

## Problem
Today the WhatsApp and Call buttons on a listing are plain `wa.me` and `tel:` links. A visitor can tap them and we never know. Partners such as Dada Vengurlekar's Beach House and Hotel Vedansh get their business from these taps, and a Partner admin should see "what did discovertarkarli.com send me this month?". The Platform also needs the numbers to prove its value and, later, to charge (ADR 018).

## Users and stories
- As a **Partner manager**, I see how many people viewed my listing and tapped WhatsApp or Call, per day, with where they tapped from.
- As the **Owner**, I see the same across all Partners, and which listings convert.
- As a **visitor**, I tap WhatsApp and it opens as quickly as today, with my message pre-filled, and nothing personal about me is stored.

## What a number means (be honest in the UI)
A tap on WhatsApp is **intent**, not a message sent. WhatsApp tells us nothing after it opens, so we cannot know whether the visitor sent the message or whether the Partner replied. The dashboard says **"WhatsApp taps"**, never "enquiries received" or "leads". A later, optional way to close the loop is for the Partner to mark an enquiry as "became a booking" (S5).

## Proposal
**Tracked link.** Listing buttons point to our own redirect route, for example `/go/wa/<partner-slug>?src=card`. The route records one event and then answers with a 302 to `https://wa.me/<number>?text=<pre-filled>`. The Partner's number and text come from the listing, never from the URL, so the route can't be used as an open redirect. Same for `/go/call/<slug>`, which redirects to `tel:` (some browsers block redirects to `tel:`, so it may need a tiny interstitial page; test on iOS Safari and Android Chrome in S1).

**Where the tap came from** (`src`): `card` (landing page card), `detail` (stay page), later `featured`, `guide`, `trip_plan`. This tells a Partner whether the landing page or its own page works.

**Event** (the `usage_events` table from plan 03 S4):
`partner_id`, `meter = enquiry_click`, `channel` (`whatsapp` | `call` | `maps`), `src`, `listing_id`, `occurred_at`, `dedupe_key`.

**Counting rules.**
- Written in the same request as the redirect, but a failed write must never block the redirect (the visitor still reaches WhatsApp).
- Dedupe: the same visitor tapping the same channel on the same listing within 10 minutes counts once. The key is a hash of (daily-rotating salt + IP + user agent + listing + channel + 10-minute bucket). The raw IP and user agent are never stored, and the salt is discarded daily, so nobody can be identified or followed across days.
- Bots and previews are dropped: known crawler user agents, link-preview fetchers and HEAD requests are not counted. `/go/` is disallowed in `robots.txt` and the links carry `rel="nofollow"`.
- `listing_view` (plan 03 S4) is counted the same way, so the dashboard can show **taps ÷ views**.

**Privacy.** No cookies, no account, no IP, no phone number of the visitor and no message content are stored. Counts are aggregates per Partner. This keeps us clear of consent banners and of storing personal data under India's DPDP Act. Confirm with the CA/lawyer before go-live. The pre-filled message may include the listing name only, no tracking ids, so a Partner's WhatsApp doesn't show odd codes.

**Partner view** (Partner console, plan 02): last 7, 30 and 90 days; line of taps per day; split by channel and by `src`; views, taps and tap rate; compared with the previous period. Mobile first, big numbers, plain words. Daily roll-up table `usage_daily` rebuilt from raw events by the daily cron, so the page is cheap.

**Owner view** (Platform console): the same across Partners, sortable, plus a CSV export.

**Decided (2026-11-30): dashboard only.** No weekly WhatsApp summary for now. It can be added later through the Platform's WhatsApp channel (plan 06) if Partners ask.

## Safety and abuse
- The redirect route has a per-IP rate limit, so a script can't inflate a Partner's numbers or fill the table.
- The Partner dashboard never shows other Partners' data (row-level security from plan 01; the isolation suite covers `usage_events` and `usage_daily`).
- Raw events are kept 13 months, roll-ups kept longer.
- If tracking is down or blocked by an ad blocker, the button still works. Numbers can undercount; the dashboard says "tracked taps".

## Slices
| Slice | What | Depends |
|---|---|---|
| S1 | Migration for `usage_events`; `/go/wa/<slug>` and `/go/call/<slug>` routes; stay cards and pages use them; dedupe and bot rules | none (listings exist). **Status: in review.** The call route exists and is tested, but the Call buttons stay direct `tel:` links until TC-ENQ-10 passes on real phones (open question 2); WhatsApp buttons are tracked. Rate limit is per server instance (best effort). Raw-event retention comes with S2 |
| S2 | `listing_view` events, `usage_daily` roll-up in the daily cron | S1 |
| S3 | Partner console "Your activity" page | S2, plan 02 |
| S4 | Owner view across Partners, CSV export | S2, plan 02 |
| S5 | Optional: Partner marks an enquiry "became a booking" | S3 |

## Test cases (to write with each slice)
| TC | Case | Level |
|---|---|---|
| TC-ENQ-01 | A WhatsApp tap records one `enquiry_click` and redirects 302 to `wa.me` with the number and pre-filled text from the listing | int |
| TC-ENQ-02 | The redirect cannot be pointed at another URL or number through query parameters | int |
| TC-ENQ-03 | The same visitor tapping twice within 10 minutes counts once; after 10 minutes, twice | int |
| TC-ENQ-04 | A failing event write never blocks the redirect | int |
| TC-ENQ-05 | Crawlers, HEAD requests and link-preview fetchers are not counted | unit |
| TC-ENQ-06 | No IP, user agent or visitor identifier is stored in `usage_events` (schema and row check) | int |
| TC-ENQ-07 | A hidden or suspended Partner's `/go/` links return 404 and record nothing | int |
| TC-ENQ-08 | A Partner sees only its own taps; the Owner view sums across Partners correctly | int |
| TC-ENQ-09 | Roll-ups rebuilt from raw events give identical results | int |
| TC-ENQ-10 | On iOS Safari and Android Chrome the WhatsApp and Call buttons open the app as fast as a direct link | manual |

## Open questions
1. ~~Weekly WhatsApp summary?~~ Decided: no, dashboard only.
2. Should Call taps be tracked at all? A `tel:` redirect adds friction on some phones. Default: track WhatsApp first, add Call if it tests clean.
3. Should Featured pricing later be based on these taps (plan 03 S7)? Default: no, flat slot price.
4. Is a 10-minute dedupe window right? Default: yes.

## Done when
S1–S4 are `done` and F-ENQ shows Built.
