# Vision: Discover Tarkarli

Where the product is going and why. What is built and what comes next is in the [roadmap](roadmap.md); the vocabulary is in the [glossary](../GLOSSARY.md).

## The problem
Tarkarli, on the Sindhudurg coast of Maharashtra, has some of India's clearest water, scuba and snorkelling, backwaters, Sindhudurg Fort and real Malvani food. Planning a trip there is still hard:

- Most homestays take bookings by phone and WhatsApp. Availability is a guess, and deposits move by UPI screenshot.
- Scuba, parasailing, boat and backwater operators sell on the beach or by word of mouth. Prices are not visible in advance.
- Big travel sites list a handful of hotels and miss the family-run places. Their commissions are high for small owners.

## The idea
**Discover Tarkarli is the local, trusted way to plan and book the Malvan coast.** It is enquiry-first: every business gets a fast listing with WhatsApp and call buttons, and a few anchor stays also take bookings online.

| For travellers | For local businesses |
|---|---|
| Find family-run stays, kitchens, shops and experiences in one place | A free basic listing, applied for and edited from a phone |
| Talk to the business directly | Enquiries without commission |
| Live availability and booking at the anchor stays | A booking engine, staff alerts and admin, for the stays that need it |
| Honest local guides: beaches, the fort, food, seasons | Guests who arrive knowing what to expect |

## How it fits together
```
discovertarkarli.com
 ├── Stays        listings; anchor stays bookable    ← Golden Tide Retreat, Partner #1
 ├── Food, shops, experiences    listings with WhatsApp and call buttons
 └── Guides       where to go, when, how to get there (planned)

One platform underneath: Partners, listings, rooms, bookings, payments, messages, admin
```

- **The Platform** is the front door: it lists businesses and publishes guides.
- **A Partner** is one business. It owns its details, prices, staff and policies, and is paid directly by its guests.
- **A Partner site** is a bookable stay's own branded pages, at `/stays/<slug>` or later on its own domain, using the same calendar.

## How it earns
Basic listings are free. Later income is flat fees: Featured placement and, once Usage proves its worth, a plan. It is **never a share of the booking value**, for tax reasons (ADR 019 addendum). The Platform holds no guest money (ADR 018).

## Principles
- **Prove demand before building more.** Work must help Golden Tide take bookings or show that pilot Partners get enquiries (ADR 031).
- **Build for many Partners.** Every Partner-owned table has `partner_id` and row-level security. Nothing new assumes a single property.
- **Phone first**, for guests and for Partners.
- **No lock-in.** Plain Node, plain Postgres, every provider behind an interface.

## Why start in Tarkarli
- **Local and specific beats generic.** A site that knows the tides, the scuba season and which kitchen makes the best solkadhi earns trust a national site can't.
- **Proven on a real property.** Golden Tide Retreat runs on this software.
- **Repeatable.** If the model works here, the same platform can serve the next stretch of the Konkan coast. Other destinations are deferred until then.

## Later, if demand is proven
Each item needs its own decision first; none is promised.
- Online booking for more stays, then room types and calendar sync with travel sites.
- Bookable experiences with slots, capacity and waivers.
- A Trip plan that gathers listings from several Partners, without a shared payment.
- Malvani and Konkani touches, on top of the Marathi and Hindi guest pages.
- One checkout with split payments. This would make the Platform a marketplace for tax, so it waits for a settled tax position and volume.

## Decided
| Topic | Decision | Record |
|---|---|---|
| Money | Each Partner is the merchant of record | ADR 018 |
| Online booking | Only on a Partner site, and until a CA advises otherwise only for Partners that are GST-registered or liable to be | ADR 019 |
| Tax | Each Partner has a Tax profile; GST is added only by a registered Partner | ADR 032 |
| Scope | Enquiry-first; Golden Tide and up to two pilot stays bookable | ADR 031 |
| Joining | Businesses apply themselves; the Owner approves each one | ADR 030 |
| Brand themes | Water sports, Malvani food, beach life, Maratha navy history and Sindhudurg Fort | Owner, 2026-11-24 |

Still open: the first pilot Partners, and everything in [Decisions waiting](owner-checklist.md#decisions-waiting).
