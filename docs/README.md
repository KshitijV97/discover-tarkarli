# Discover Tarkarli: documentation

Start at [../AGENTS.md](../AGENTS.md) (rules, invariants, commands). Vocabulary: [../GLOSSARY.md](../GLOSSARY.md).

| Doc | What's inside |
|---|---|
| [vision.md](vision.md) | The direction: discovertarkarli.com marketplace, Golden Tide Retreat as Partner #1 |
| [roadmap.md](roadmap.md) | **What is built, in flight and planned**, including every plan's slices. The only planning doc |
| [owner-checklist.md](owner-checklist.md) | Things only the owner can do: Razorpay onboarding, hosting move to Mumbai, CA opinion, accounts, DNS, content |
| [architecture.md](architecture.md) | Layers, module map, request flows, Partner isolation, extension points |
| [booking-rules.md](booking-rules.md) | Stay, occupancy, meals, cutoff, pricing, GST, deposit rules |
| [data-model.md](data-model.md) | Tables, constraints, triggers, migrations |
| [payments.md](payments.md) | Razorpay deposit flow, webhooks, edge cases, adding providers |
| [notifications.md](notifications.md) | Events, WhatsApp / SMS / Telegram channels, routing, templates |
| [auth.md](auth.md) | Sign-in (Auth.js + Google), roles, phone OTP plan |
| [admin.md](admin.md) | Admin dashboard: what's built, how to add a page or setting |
| [api.md](api.md) | HTTP endpoints |
| [configuration.md](configuration.md) | Every env var and every `settings` key |
| [design-system.md](design-system.md) | Theme tokens, components, copy and branding, link previews |
| [deployment.md](deployment.md) | Supabase + Vercel setup, cron, moving to another host |
| [development.md](development.md) | Local setup, scripts, conventions |
| [testing.md](testing.md) | The three test commands, case ids, how to write integration tests |
| [manual-test-plan.md](manual-test-plan.md) | Manual cases for every built feature, with expected results and worked numbers |
| [release-process.md](release-process.md) | How work ships: branch, PR, owner merges, Vercel deploy, rollback |
| [decisions.md](decisions.md) | Architecture decision log (ADRs). Add new ones at the bottom |

**Keep these docs current:** any change to behaviour, schema, settings, env vars or endpoints updates the relevant doc in the same change. Planned work lives only in [roadmap.md](roadmap.md); do not start a new doc per idea.
