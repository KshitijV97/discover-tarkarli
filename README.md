# Discover Tarkarli

**Book the Malvan coast the local way.** Stays, food and sea adventures in Tarkarli, on one site, run by the people who live there.

> 🌊 Live at **[discovertarkarli.com](https://discovertarkarli.com)**. First Partner: **Golden Tide Retreat**, a pet-friendly beachfront homestay you can book online.

## Why this exists
Tarkarli has some of the clearest water in India: scuba and snorkelling, the backwaters of the Karli river, Sindhudurg Fort, and Malvani food you can't get anywhere else.

Planning a trip there still means ten phone calls. Homestays take bookings on WhatsApp, deposits arrive as UPI screenshots, and dive slots are sold on the beach. The national travel sites list a few hotels and miss the family-run places.

| Travellers get | Local businesses get |
|---|---|
| 🏠 Stays, food, shops and experiences in one place | 📝 A free basic listing they apply for and edit themselves |
| 💬 Direct WhatsApp and call buttons, no middleman | 📊 A count of the WhatsApp and call taps they receive |
| 🗓 Live availability and online booking at Golden Tide Retreat | 📷 Rates, text and photos updated from a phone |
| 🍛 Meals planned day by day with the room | 💰 Guests pay them directly. Discover Tarkarli never holds guest money |

## What works today
- **Listings.** Businesses apply at [/partners](https://discovertarkarli.com/partners), the owner approves, and their page goes live. Partner owners edit their own details and photos.
- **Booking engine (Golden Tide Retreat).** Calendar with sold-out nights, live availability and multi-room stays. A Postgres constraint makes double-booking impossible.
- **Meal planning.** Breakfast included; lunch and dinner by headcount, editable until a cutoff.
- **Prices and tax.** The server recomputes every price. GST is added only when the business is registered for it.
- **Admin for small teams.** Arrivals, check-in and check-out, desk payments, date and room changes, settings, message log and audit log.
- **Sign-in.** Invited staff and Partners use Google, an authenticator app or a passkey. Google sign-in works for named test users until its app is published.
- **Languages.** Guest pages in English, Marathi and Hindi.
- **Built, waiting for accounts and keys:** online deposits (Razorpay), booking messages by Telegram and SMS, and receiving guests' WhatsApp messages.

What comes next, and in what order, is in the **[roadmap](docs/roadmap.md)**. The longer view is in the **[vision](docs/vision.md)**.

## Want to list your business?
Run a homestay, a dive centre, a boat tour, a shop or a Malvani kitchen in Tarkarli, Malvan or Devbag? See **[discovertarkarli.com/partners](https://discovertarkarli.com/partners)**.

## For developers
Next.js 14 (App Router) · TypeScript (strict) · Tailwind · PostgreSQL (`postgres.js`) · Auth.js · Razorpay · Vitest · Playwright

It runs on any Node host with any Postgres. It is hosted in Mumbai on Google Cloud Run and Supabase ([deployment](docs/deployment.md)).

```bash
cp .env.example .env.local
npm install
npm run db:up && npm run db:migrate && npm run db:seed
npm run dev        # http://localhost:3000
npm test
```
Without payment or messaging keys, bookings confirm at once and messages are logged as skipped, so the whole flow works on a laptop.

| Start here | For |
|---|---|
| [AGENTS.md](AGENTS.md) | Rules, invariants and commands, for people and coding agents |
| [docs/](docs/README.md) | Every technical and product document |
| [Features](docs/functional.md) and [user journeys](docs/user-journeys.md) | What the product does, with diagrams |
| [User guide](docs/user-guide.md) | How staff, Partner owners and platform admins use the site |
| [Runbook](docs/runbook.md) | Routine checks, and what to do when something breaks |
| [Documentation manifest](docs/MANIFEST.md) | Which source files each doc describes |
| [Roadmap](docs/roadmap.md) and [backlog map](https://github.com/KshitijV97/discover-tarkarli/issues/47) | What is built, in flight and planned |
| [GLOSSARY.md](GLOSSARY.md) | What Partner, Listing and Enquiry mean here |

## Copyright and licence
Copyright (c) 2026 Kshitij Vengurlekar. All rights reserved.

This repository is **source-available, not open source**. You may read the code to evaluate and learn from it. Running it for a business, copying, modifying, redistributing or offering it as a hosted service needs prior written permission. See [LICENSE](LICENSE).
