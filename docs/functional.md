# What the product does

A feature-by-feature index of what is built. Where a reference doc already holds the rules, this page links to it. Listings, applications, counting and languages have no other home, so their rules are here.

What is planned is in the [roadmap](roadmap.md). Diagrams are in [user-journeys.md](user-journeys.md), and step-by-step help is in [user-guide.md](user-guide.md).

## Features

| Feature | Who uses it | Where on the site | Rules |
|---|---|---|---|
| Find a stay, food, shop or experience | Guest | `/`, `/stays/<slug>`, `/local/<slug>`, `/food` | [Listings](#listings) |
| Contact a business directly | Guest | WhatsApp, Call and Maps buttons on a listing | [Counting](#counting-views-and-taps) |
| Book rooms (Golden Tide Retreat only) | Guest | `/book` | [booking-rules.md](booking-rules.md) |
| Plan and change meals | Guest | `/book`, then `/booking/<token>` | [booking-rules.md](booking-rules.md#meals) |
| Pay a deposit online (off until Razorpay keys are set) | Guest | `/booking/<token>` | [payments.md](payments.md) |
| See past and coming bookings | Signed-in guest | `/account` | [auth.md](auth.md) |
| Read the site in English, Marathi or Hindi | Guest | Every guest page | [Languages](#languages) |
| Apply to be listed | Business owner | `/partners`, `/partners/apply` | [Applications](#partner-applications) |
| Read travel guides | Guest | `/guides`, `/guides/<slug>` | [Guides](#guides) |
| Ask for agent rates | Travel agent | `/travel-agents` | [Travel agents](#travel-agents) |
| See views and taps per day | Partner owner and staff | `/console/<slug>/activity` | [Counting](#counting-views-and-taps) |
| Edit a listing and its photos | Partner owner | `/console/<slug>/listing`, `/console/<slug>/photos` | [Listings](#listings), [admin.md](admin.md#partner-console) |
| Run the property day to day | Staff | `/admin` | [admin.md](admin.md) |
| Change prices, rooms, menu and settings | Property admin | `/admin/rooms`, `/admin/menu`, `/admin/settings` | [admin.md](admin.md), [configuration.md](configuration.md) |
| Review applications, hide a Partner, invite people | Platform admin | `/admin/applications`, `/admin/partners`, `/admin/team` | [admin.md](admin.md#partners-platform-admins-only), [auth.md](auth.md) |
| Messages to guests, staff and the kitchen | Automatic | Log at `/admin/notifications` | [notifications.md](notifications.md) |
| Daily reminders, kitchen summary and clean-up | Automatic | Once a day | [api.md](api.md#cron-bearer-cron_secret) |
| Receive guests' WhatsApp messages (off until the number exists) | Automatic | No screen yet | [notifications.md](notifications.md#whatsapp-our-number-and-its-monthly-allowance) |

## Listings
A listing is a Partner's public page. Rules: `src/lib/listings.ts`, `src/lib/partner-application.ts`.

- **Who sees it.** A listing is public only when it is published **and** its Partner is active. Otherwise its page and its counted links return 404.
- **Address.** Stays are at `/stays/<slug>`; food, shops and experiences are at `/local/<slug>`. The slug comes from the business name and gets a number when it is taken (`sea-view`, `sea-view-2`).
- **Buttons.** WhatsApp, Call and Maps show only when the Partner has given that number or link. **Book online** shows only for a listing with a booking page, which today is Golden Tide Retreat.
- **Price.** "From ₹2,500 / night" for a stay, "From ₹2,500" for others, or "Ask for rates" when no price is set.
- **What an owner can change.** Rates, text, contact details, area, map link and up to 12 photos, public as soon as they are saved. The name and kind of business were approved, so only the platform team changes those.
- **Limits on text.** One line: 5 to 90 characters. Short description: 40 to 400. More details: up to 2,000. Highlights: up to 6, each up to 60 characters. Map links must be Google Maps links.
- **Hiding a Partner** takes its page and card off the site and deletes nothing. For Golden Tide it does not stop online booking: `/book` does not check it.

## Partner applications
Rules: `src/lib/partner-application.ts`, `src/lib/server/platform-applications-repo.ts`. Decision: ADR 030.

| State | Meaning | Applicant can edit |
|---|---|---|
| `draft` | Saved, not sent | Yes |
| `submitted` | Waiting for review | No |
| `changes_requested` | Sent back with a note | Yes |
| `approved` | Listing is live and the applicant is its owner | No, uses the console instead |
| `declined` | Refused with a note | No, can start a new one |

- Applying needs a sign-in. One person has at most one open application, and can apply for another business once it is decided.
- A draft can be incomplete. Sending checks every field, and what was typed is kept when something is wrong.
- The applicant must confirm that they run the business before sending.
- **Asking for changes** and **declining** need a note.
- Emails go to platform admins and the applicant only when account email is set up. The application page always shows the current state.

## Counting views and taps
Partners see how many people opened their page and tapped to contact them. Rules: `src/lib/enquiry.ts`, `src/lib/usage.ts`. Decisions: ADR 039 and plan 13 in the [roadmap](roadmap.md).

- **View:** a person opened the listing's own page. Seeing its card on the home page is not a view.
- **Tap:** a person used a counted link, `/go/wa/<slug>` or `/go/call/<slug>`. The link then opens WhatsApp or the phone.
- **WhatsApp and Call buttons** on cards and listing pages both use the counted link. Phone numbers written out elsewhere, such as in the footer, open the phone directly and are not counted.
- The same visitor, listing and button counts once in 10 minutes. Known bots and link previews are left out, and one address counts at most 30 times a minute.
- No address, device or visitor id is stored. Single events are deleted after 13 months; daily totals stay.
- A tap shows interest, not a sent message or a booking.
- The console shows the last 30 days. The activity page shows each day for 7, 30 or 90 days, today included, next to the same number of days before.
- The activity page compares page views only with taps made on that page, because a tap on a card has no matching view.

## Guides
Short answers for trip planning, in English, in `src/content/guides.ts`. Decision: ADR 041.

- Each guide opens with a two or three sentence answer, then details, common questions, its sources and the date it was checked. Published stays are listed under it.
- State only what a source or the owner confirms. When sources disagree, give the range. Change `updated` only after checking the facts again.
- Flights, boat seasons and fares change: check them before each season.

## Travel agents
`/travel-agents` invites agents to sell Golden Tide's rooms (plan 17, ADR 038). It shows public prices, live availability and how a booking works. Agent rates and commission are **never** printed there: agents ask for the rate card. Its buttons are not counted as guests' taps, and it only says that agent bookings are paused while Golden Tide is hidden, because the footer links to it from every page.

## Search and AI visibility
Rules: `src/lib/seo.ts`, `src/lib/structured-data.ts`, `src/lib/llms.ts`. Decision: ADR 041.

- Every public page has its own title, description and canonical address, and is in `/sitemap.xml`. A new fixed page must be added to `publicPages()`.
- Pages carry schema.org facts: the site, each Partner, guides, questions and breadcrumbs. Facts must also be visible on the page. No ratings are given, because we collect none.
- Partners' phone numbers are left out of these facts and of `/llms.txt`, so contact goes through the counted buttons. Golden Tide's own number is included, as it is in the footer.
- Search engines and AI assistants may read all public pages.
- Search engines see the English text, because Marathi and Hindi share the same addresses (ADR 036).

## Languages
Rules: `src/lib/i18n/translate.ts`. Decision: ADR 036.

- Guest pages are in English, Marathi and Hindi. The first match wins: the language chosen with the switch, then the first of the three in the browser's own list, then English.
- What a Partner writes shows as written, unless the same words are in our translation list.
- Guides, the travel agent page, legal pages, staff sign-in, the application, the console, the admin and messages are in English.
