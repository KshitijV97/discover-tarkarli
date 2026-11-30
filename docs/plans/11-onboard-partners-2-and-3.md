# 11 · Onboard Partners #2 and #3 (Dada Vengurlekar's Beach House, Hotel Vedansh)

> **Status: In progress.** S1 is built; the rest is Draft and waits on the owners' details. Depends on: nothing for S1. Later slices depend on plans 01, 02, 03 as noted. Feature ids: **F-LST** (first part). Glossary: Partner, Listing, Enquiry. ADRs 018, 019, 022.

## Problem
Two more local stays should be on discovertarkarli.com now, but the tenancy core and console (plans 01, 02) are not built. The owner also wants the landing page to stop being one property's marketing page and become a front door for several.

## The two Partners
| | Golden Tide Retreat (#1) | Dada Vengurlekar's Beach House (#2) | Hotel Vedansh (#3) |
|---|---|---|---|
| Pitch | Beachfront homestay with a Konkan kitchen | **Family fun, mom-and-pop style, on the beach.** A tiled, old-style house | A hotel stay in Tarkarli (details to come) |
| Rooms | 6, AC | 4, **non-AC**, rustic feel | unknown |
| Booking | Online on its own page | Enquiry by WhatsApp or call | Enquiry by WhatsApp or call |
| Photos | Real | **None yet** (placeholder shown) | **None yet** (placeholder shown) |
| Price | Hidden per plan 10 later | Unknown ("Ask for rates") | Unknown ("Ask for rates") |

Dada's house sits almost at Golden Tide's location, so the page positions it as the traditional, lower-key alternative, not a competitor.

## Landing page structure (decided)
1. Hero: "Stay, eat and explore on the Konkan coast", with links to Stays and Local food.
2. **Stays**: one card per published stay (photo or placeholder, tagline, rooms, AC or non-AC, price or "Ask for rates", WhatsApp / Call / Details, or Book online where the Partner has it).
3. Experiences (existing photo grid).
4. Food teaser linking to `/food`.
5. Why Discover Tarkarli: local hosts, arrange directly, ask first.

Not built yet: Featured ordering, filters (add an AC / non-AC filter once there are more than about five stays), a "List your business" call to action, date search across stays.

## Slices

### S1 · Listings layer and landing page: `done` (this PR)
Migration `0007_partners_listings.sql` (tables plus the three Partners and listings). `/` is the new landing page. Golden Tide's old home page moved to `/stays/golden-tide-retreat`. `/stays/[slug]` shows any published stay. Header and footer are Platform-level.

| TC | Case | Level | Suite |
|---|---|---|---|
| TC-LST-02 | Draft listings and suspended Partners never appear publicly | int | S |
| TC-LST-04 | The three seeded stays list in order, Golden Tide first | int | S |
| TC-LST-13 | A WhatsApp link has digits only and the pre-filled text | unit | S |
| TC-LST-14 | A Partner with no number gets no contact link | unit | S |
| TC-LST-15 | Unknown rooms, AC or price show honest labels | unit | S |
| TC-LST-16 | A stay page resolves by Partner slug | int | S |

### S1b · Owner on/off switch: `done` (this PR)
`/admin/partners` page, `npm run partner:status`, and a `partner-listing` skill. Hiding a Partner removes it from the landing page, its stay page and Golden Tide's own page. See ADR 023. Cases: TC-PAR-01 to 03.

### S2 · Real details and photos: `blocked: owner` 
- Dada: photos of the house and rooms, room names, starting rate, meals offered, check-in times, amenities.
- Vedansh: everything (room count, AC, rate, photos, hours). Until then its page says details are coming.
- Photos must be ones the owners approved; the repo is public, so upload them to storage, never commit them. Apply as a new migration until the listing editor exists.

### S3 · Move onto the real tenancy core: `todo` (depends on plan 01)
Plan 01 adds `partner_id`, RLS and request-scoped context. This slice points `listings` at it (they already have `partner_id`), adds `listings` to the isolation suite (plan 03 S1's TC-LST-03), and drops the seed rows from the migration in favour of the console.

### S4 · Listing editor and Usage: `todo` (depends on plans 02 and 03 S1, S4)
Dada's family and Vedansh's team edit their own listing from a phone, and can pause or resume it (plan 12, "Pause versus suspend"). Enquiry clicks go through the redirect route and record `enquiry_click` Usage, replacing the direct `wa.me` links; designed in [plan 13](13-enquiry-tracking.md).

### S5 · Online booking for Dada's house: `todo` (depends on plan 03 S3)
If the family wants it. Needs rooms, rates and a payment account for them, and a CA answer on tax (ADR 019).

## Open questions
1. Does Dada's house want online booking or stay enquiry-only?
2. Does Hotel Vedansh want to be featured, and does it have a GSTIN?
3. Should the AC / non-AC choice be a landing-page filter now? Default: no, there are three stays.
