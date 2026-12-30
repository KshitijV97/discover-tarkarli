# Discover Tarkarli: documentation

Start at [../AGENTS.md](../AGENTS.md) (rules, invariants, commands). Vocabulary: [../GLOSSARY.md](../GLOSSARY.md).

| Doc | What's inside |
|---|---|
| [MANIFEST.md](MANIFEST.md) | Which source files govern which doc. Read it before changing code |
| [vision.md](vision.md) | The direction: what the product is for, how it earns, and what is decided |
| [roadmap.md](roadmap.md) | **What is built, in flight and planned**, including every plan's slices. Start here for anything planned |
| [plans/18-room-sync.md](plans/18-room-sync.md) | Plan 18 in full: room sync with Airbnb, Booking.com, Agoda and later MakeMyTrip and Goibibo. Its code to copy is in [plans/18-room-sync-code.md](plans/18-room-sync-code.md) |
| [owner-checklist.md](owner-checklist.md) | What only the owner can do or decide: tax, accounts, the hosting move, pilots, content |
| [architecture.md](architecture.md) | Layers, module map, request flows, Partner isolation, extension points |
| [functional.md](functional.md) | What the product does, feature by feature, with links to the rules |
| [user-journeys.md](user-journeys.md) | Diagrams of what guests, applicants, Partners, staff and platform admins do |
| [user-guide.md](user-guide.md) | Step-by-step help for staff, Partner owners and platform admins |
| [booking-rules.md](booking-rules.md) | Stay, occupancy, meals, cutoff, pricing, GST, deposit rules |
| [data-model.md](data-model.md) | Tables, constraints, triggers, migrations |
| [payments.md](payments.md) | Razorpay deposit flow, webhooks, edge cases, adding providers |
| [notifications.md](notifications.md) | Events, Telegram and SMS channels, routing, templates, the WhatsApp number and its allowance |
| [auth.md](auth.md) | Sign-in (Google, authenticator code, passkeys), roles, invites |
| [admin.md](admin.md) | Admin dashboard and Partner console: what's built, how to add a setting |
| [api.md](api.md) | HTTP endpoints |
| [configuration.md](configuration.md) | Every env var and every `settings` key |
| [design-system.md](design-system.md) | Theme tokens, components, copy and branding, link previews |
| [deployment.md](deployment.md) | Hosting today, Google Cloud in Mumbai, spending limits, moving hosts |
| [runbook.md](runbook.md) | Routine checks, and what to do when something breaks |
| [development.md](development.md) | Local setup, scripts, conventions |
| [testing.md](testing.md) | Test levels, commands, case ids, how to write integration tests |
| [manual-test-plan.md](manual-test-plan.md) | Manual cases for every built feature, with expected results and worked numbers |
| [release-process.md](release-process.md) | How work ships: branch, PR, owner merges, deploy, rollback |
| [decisions.md](decisions.md) | Architecture decision log (ADRs). Add new ones at the bottom |

**Keep these docs current:** any change to behaviour, schema, settings, env vars or endpoints updates the relevant doc in the same change. Planned work lives in [roadmap.md](roadmap.md); do not start a new doc per idea. Plan 18 is the one exception (ADR 042).
