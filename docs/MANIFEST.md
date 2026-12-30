# Documentation manifest

Which doc covers what, and which source files govern each doc. **Read this before changing code**, and update the matching doc in the same pull request as the code.

[README.md](README.md) is the reader's index. This file is the map from code to docs. Rules stay in [AGENTS.md](../AGENTS.md). Why this exists: ADR 040 in [decisions.md](decisions.md).

Run `./scripts/verify-docs.sh` before finishing any task. It checks this file and all the docs, and warns when a governed file changed without its doc.

## Doc inventory
One line per doc. A new doc needs a row here, a row in the matrix and a link from [README.md](README.md).

| File | Covers |
|---|---|
| [README.md](../README.md) | Public introduction, what works, quick start, licence |
| [AGENTS.md](../AGENTS.md) | Rules, invariants and commands for people and agents |
| [CLAUDE.md](../CLAUDE.md) | Imports AGENTS.md; Claude Code specifics |
| [GLOSSARY.md](../GLOSSARY.md) | Product vocabulary |
| [LICENSE](../LICENSE) | Source-available licence |
| [pull_request_template.md](../.github/pull_request_template.md) | Pull request checklist |
| [partner-listing skill](../.claude/skills/partner-listing/SKILL.md) | Turning a Partner's listing on or off |
| [README.md](README.md) | Index of the docs folder |
| [vision.md](vision.md) | Product direction, how it earns, what is decided |
| [roadmap.md](roadmap.md) | Built, in flight and planned work |
| [18-room-sync.md](plans/18-room-sync.md) | Plan 18 in full: syncing rooms with travel portals, slice by slice |
| [18-room-sync-code.md](plans/18-room-sync-code.md) | Tested code to copy for plan 18. Deleted once S5 is merged |
| [owner-checklist.md](owner-checklist.md) | Accounts, decisions and content only the owner can supply |
| [architecture.md](architecture.md) | Layers, module map, key flows, Partner isolation, extension points |
| [api.md](api.md) | HTTP endpoints, webhooks, cron |
| [data-model.md](data-model.md) | Tables, triggers, functions, row-level security |
| [configuration.md](configuration.md) | Env vars and `settings` keys |
| [auth.md](auth.md) | Sign-in, roles, invites, Google set-up, phone OTP plan |
| [payments.md](payments.md) | Razorpay deposit flow and edge cases |
| [notifications.md](notifications.md) | Events, channels, routing, WhatsApp allowance |
| [booking-rules.md](booking-rules.md) | Stays, meals, pricing, GST, deposit, cancellation, status flow |
| [admin.md](admin.md) | Admin dashboard, Partner console, code map |
| [design-system.md](design-system.md) | Theme tokens, motion, components, copy, link previews |
| [development.md](development.md) | Local setup, scripts, conventions |
| [testing.md](testing.md) | Test levels, case ids, how to write tests |
| [manual-test-plan.md](manual-test-plan.md) | Manual cases for every built feature |
| [deployment.md](deployment.md) | Hosting, domain, limits, moving hosts |
| [release-process.md](release-process.md) | Branch, pull request, deploy, rollback |
| [decisions.md](decisions.md) | Decision log, append only |
| [functional.md](functional.md) | What the product does: feature index, listings, applications, counting, languages |
| [user-journeys.md](user-journeys.md) | One diagram per journey, for what is built |
| [user-guide.md](user-guide.md) | Step-by-step help for staff, Partner owners and platform admins |
| [runbook.md](runbook.md) | Routine checks, and what to do when something breaks |

## Coverage matrix

A path ending in `/` covers everything below it. When several paths match a file, the most specific one decides: `src/app/admin/` wins over `src/app/`. When that path is listed for several docs, check each of them; often only one needs a change. The script reads this table, so keep its three columns.

| Domain | Doc | Governed by |
|---|---|---|
| 1. Architecture (`architecture`) | [architecture.md](architecture.md) | `src/app/`, `src/lib/server/db.ts`, `src/lib/server/partner-context.ts`, `src/lib/i18n/`, `infra/`, `Dockerfile`, `next.config.mjs` |
| 2. Technical (`technical`) | [api.md](api.md) | `src/app/api/`, `src/app/go/`, `src/app/llms.txt/`, `src/lib/booking/schemas.ts`, `src/lib/server/http.ts` |
| 2. Technical | [data-model.md](data-model.md) | `db/migrations/`, `db/seed.sql` |
| 2. Technical | [configuration.md](configuration.md) | `.env.example`, `src/lib/settings.ts`, `src/lib/server/settings-repo.ts`, `infra/gcp/variables.tf`, `infra/gcp/main.tf` |
| 2. Technical | [auth.md](auth.md) | `src/auth.ts`, `src/lib/auth/`, `src/lib/email/`, `src/lib/server/session.ts`, `src/lib/server/passkeys.ts`, `src/lib/server/platform-staff-auth.ts`, `src/lib/server/platform-users-repo.ts`, `src/lib/server/platform-team-repo.ts`, `src/components/auth/`, `src/app/signin/`, `src/app/setup/`, `scripts/invite.mjs`, `scripts/lib/invite.mjs` |
| 2. Technical | [payments.md](payments.md) | `src/lib/payments/`, `src/lib/server/payments.ts`, `src/app/api/payments/`, `src/app/api/webhooks/razorpay/`, `src/components/booking/PayDeposit.tsx` |
| 2. Technical | [notifications.md](notifications.md) | `src/lib/notifications/`, `src/lib/whatsapp/`, `src/lib/server/notify.ts`, `src/lib/server/whatsapp-send.ts`, `src/lib/server/whatsapp-repo.ts` |
| 2. Technical | [design-system.md](design-system.md) | `src/theme/theme.config.ts`, `tailwind.config.ts`, `src/lib/theme.ts`, `src/components/ui/`, `src/components/fx/`, `src/content/`, `src/components/home/`, `src/components/site/`, `src/lib/images.ts`, `src/lib/seo.ts`, `scripts/site-photos.mjs` |
| 2. Technical | [development.md](development.md) | `package.json`, `docker-compose.yml`, `.githooks/pre-push`, `scripts/migrate.mjs`, `scripts/seed.mjs`, `scripts/verify-docs.sh` |
| 2. Technical | [testing.md](testing.md) | `e2e/`, `src/test/`, `vitest.config.ts`, `vitest.integration.config.ts`, `playwright.config.ts` |
| 3. Functional (`functional`) | [booking-rules.md](booking-rules.md) | `src/lib/booking/`, `src/lib/dates.ts`, `src/lib/money.ts`, `src/lib/server/bookings.ts`, `src/lib/server/rooms-repo.ts`, `src/app/book/` |
| 3. Functional | [admin.md](admin.md) | `src/app/admin/`, `src/app/console/`, `src/lib/admin/`, `src/lib/server/admin-bookings.ts`, `src/lib/server/admin-repo.ts`, `src/lib/server/catalog-repo.ts`, `src/lib/server/menu-repo.ts`, `src/lib/server/audit-repo.ts`, `src/lib/server/platform-partners-repo.ts`, `src/lib/server/platform-listing-photos.ts`, `src/lib/server/photo-image.ts`, `src/lib/shrink-photo.ts`, `src/lib/listing-photos.ts`, `src/lib/storage/`, `src/components/admin/`, `scripts/partner-status.mjs` |
| 3. Functional | [functional.md](functional.md) | `src/lib/listings.ts`, `src/lib/activity.ts`, `src/lib/server/activity-repo.ts`, `src/lib/structured-data.ts`, `src/lib/llms.ts`, `src/content/guides.ts`, `src/components/seo/`, `src/app/guides/`, `src/app/travel-agents/`, `src/app/sitemap.ts`, `src/app/robots.ts`, `src/lib/partner-application.ts`, `src/lib/application-messages.ts`, `src/lib/enquiry.ts`, `src/lib/usage.ts`, `src/lib/i18n/`, `src/lib/server/i18n.ts`, `src/components/i18n/`, `src/lib/server/enquiry-repo.ts`, `src/lib/server/platform-applications-repo.ts`, `src/lib/server/platform-listing-editor.ts`, `src/lib/server/platform-listings-repo.ts`, `src/lib/server/platform-usage-repo.ts`, `src/lib/server/daily-jobs.ts`, `src/components/partners/`, `src/components/discover/`, `src/app/partners/`, `src/app/stays/`, `src/app/local/` |
| 4. User journeys (`user-journeys`) | [user-journeys.md](user-journeys.md) | `src/app/`, `src/components/booking/`, `src/components/discover/`, `e2e/` |
| 5. User guides (`user-guide`) | [user-guide.md](user-guide.md) | `src/app/admin/`, `src/app/console/`, `src/app/partners/`, `src/app/account/` |
| 6. Decisions (`decisions`) | [decisions.md](decisions.md) | none: add an entry when choosing between real alternatives |
| 7. Operations (`runbook`) | [deployment.md](deployment.md) | `infra/`, `Dockerfile`, `vercel.json`, `scripts/vercel-build.mjs`, `scripts/move-region.mjs`, `scripts/move-steps.mjs`, `scripts/lib/copy-database.mjs`, `scripts/lib/copy-photos.mjs`, `scripts/run-daily.mjs` |
| 7. Operations | [release-process.md](release-process.md) | `.github/workflows/ci.yml`, `.githooks/pre-push`, `scripts/smoke.mjs` |
| 7. Operations | [runbook.md](runbook.md) | `infra/gcp/main.tf`, `scripts/run-daily.mjs`, `scripts/smoke.mjs`, `src/app/api/cron/`, `src/lib/server/daily-jobs.ts`, `src/lib/server/cron.ts` |
| 8. Future work (`roadmap`) | [roadmap.md](roadmap.md) | none: updated when a slice changes state |
| 8. Future work | [owner-checklist.md](owner-checklist.md) | none: updated when an owner action changes state |
| 8. Future work | [18-room-sync.md](plans/18-room-sync.md) | none: updated when a slice shows the plan is wrong |
| 8. Future work | [18-room-sync-code.md](plans/18-room-sync-code.md) | none: copied into the code, then deleted |

## Open mismatches
Where a doc or the site's own text disagrees with the code, and fixing it needs a decision. Fixed ones are removed, and none are open now. The gaps themselves are in the roadmap's [technical debt](roadmap.md#technical-debt).

| ID | Says | Code does | Needs |
|---|---|---|---|

## Missing facts
Written in the docs as `NEEDS HUMAN INPUT` markers, in square brackets with the question. Only the owner answers them; never guess. The script lists every open one.
