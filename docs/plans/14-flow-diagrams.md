# 14 · Flow documentation: sequence diagrams for every persona

> **Status: Draft (future PRD).** Depends on: nothing to start. Flows for planned features are written when those plans are built. Feature id: **F-FLOW**. Glossary: Owner, Platform admin, Partner owner, Manager, Staff, Traveller, Partner application, Support session.

## Problem
Behaviour is spread over code, plans and ADRs. Nobody (the Owner, a new developer, an AI agent, a Partner) can see in one place what each kind of person can do on the platform, or which systems are touched when they do it. Bugs and review gaps hide in the hand-offs: browser to server to database to Razorpay to WhatsApp. Mermaid sequence diagrams make those hand-offs visible, render on GitHub, and live in the repo next to the code.

## Goal
For every persona, one diagram per thing they can do, kept up to date as part of each change. Reading `docs/flows/` should answer: "who can do what, in what order, and what happens behind the scenes?"

## Personas
The owner's four names map to the glossary and plan 02 roles:

| Persona | Who | Roles (plan 02) | Today in the code |
|---|---|---|---|
| **Owner** | Kshitij | `owner`, plus Platform admin, Content editor, Finance when delegated | `ADMIN_EMAILS` admin |
| **Partner admin** | The business owner or manager of a Partner | `partner_owner`, `manager` | `admin` role at Golden Tide |
| **Partner employee** | Front desk, kitchen, housekeeping | `staff` | `STAFF_EMAILS` |
| **End user** | A traveller, signed out or signed in | none (a `guest`) | guest and `/account` |

System actors that appear in the diagrams but are not personas: **Browser**, **Next.js app**, **Postgres**, **Razorpay**, **WhatsApp / Telegram / SMS channels**, **Daily cron**, **Google sign-in**, and later **AI assistant (MCP client)** and **Platform MCP server** (plan 12).

## The flow inventory
Status: **Built** (diagram written from the code), **Planned** (diagram written when the plan is built). Each row becomes one file.

### End user (traveller)
| Flow | Status | Source |
|---|---|---|
| Browse landing page, stays and food | Built | plan 03 S1-S2 |
| Open a stay page and tap WhatsApp or Call | Built | plan 11; tap tracking in plan 13 |
| Sign in with Google (and sign out) | Built | auth.md |
| Sign in with phone OTP | Planned | auth.md, plan 02 |
| Check availability and book a room (hold, price, guest details) | Built | booking-rules.md |
| Plan meals: breakfast, lunch, dinner, cutoff | Built | booking-rules.md |
| Pay the deposit online (Razorpay order, callback, webhook) | Built | payments.md |
| Pay late after a hold expired | Built | payments.md |
| Manage a booking by link: edit meals, view, cancel | Built | booking-rules.md |
| See my bookings in `/account` | Built | auth.md |
| Web check-in and guest ID | Planned | guest-checkin.md |
| À la carte ordering and room bill | Planned | convenience-features.md |
| Produce shop order | Planned | produce-shop.md |
| Save a Trip plan | Planned | plan 03 S8 |
| Send an Enquiry to a Partner | Planned | plan 03 S4, plan 13 |
| Apply to become a Partner | Planned | plan 02 |

### Partner employee (staff)
| Flow | Status | Source |
|---|---|---|
| Sign in to the console | Built | auth.md |
| See today's bookings and check a guest in or out | Built | admin.md |
| Record a desk payment (cash, UPI, card, bank) | Built | admin.md |
| Add a staff note, resend a message | Built | admin.md |
| Change a booking's dates, rooms, guests or meals | Built | admin.md |
| Kitchen daily summary | Built | notifications.md |
| Work offline and sync | Planned | plan 05 |

### Partner admin (owner or manager)
| Flow | Status | Source |
|---|---|---|
| Everything a Partner employee can do | Built | above |
| Edit settings: deposit, meals, GST, rules, property | Built | admin.md |
| Edit rooms and menu | Built | admin.md |
| Edit notification recipients, routes and wording; theme | Built | admin.md |
| Read the audit log | Built | admin.md |
| Invite and remove team members | Planned | plan 02 |
| Edit the listing, upload photos | Planned | plan 03 S1, plan 07 |
| Pause and resume the listing | Planned | plan 12 |
| Set price visibility | Planned | plan 10 |
| Set up payment account and tax profile | Planned | plan 06 |
| See the activity dashboard (views, WhatsApp taps) | Planned | plan 13 |
| Approve a Support session's access (read the log) | Planned | plan 02 |
| Update the listing from an AI assistant | Planned | plan 12 |

### Owner
| Flow | Status | Source |
|---|---|---|
| Hide or list a Partner (page, script, SQL) | Built | ADR 023 |
| Approve or reject a Partner application | Planned | plan 02 |
| Invite Platform users and assign roles | Planned | plan 02 |
| Open and close a Support session | Planned | plan 02 |
| Sell and switch Featured slots | Planned | plan 03 S7 |
| See Usage across Partners | Planned | plan 03 S5, plan 13 |
| Run the platform from Claude Code (MCP) | Planned | plan 12 |
| Daily jobs: balance reminders, kitchen summary, expiry | Built | notifications.md |

### Cross-cutting (system flows)
| Flow | Status |
|---|---|
| Notification pipeline: `notify()`, outbox, dedupe, retry, channels | Built |
| Booking status lifecycle (state diagram) | Built (booking-rules.md) |
| Payment webhook and idempotent `recordPayment()` | Built |
| Row-level security: how a request is scoped to one Partner | Planned (plan 01) |

## Format and conventions
- **Where:** `docs/flows/<persona>/<flow>.md`, with `docs/flows/README.md` as the index (a table of persona, flow, status, and links). Cross-cutting flows live in `docs/flows/system/`.
- **One flow per file**, short: a one-line purpose, the preconditions, one `sequenceDiagram`, then **Rules and edge cases** (bullets) and **Code and docs** (links to the code files and ADRs that implement it).
- **Participants:** use the same names in every file: `User`, `Browser`, `App` (Next.js), `DB` (Postgres), `Razorpay`, `Channel` (WhatsApp/Telegram/SMS), `Cron`, `Google`. Use `actor` for people and `participant` for systems.
- **Show failures that matter:** use `alt` / `else` for the unhappy paths that have rules (hold expired, sold out, cutoff passed, payment fails, signature invalid, `23P01` double-booking mapped to HTTP 409).
- **Name the real things:** route paths (`POST /api/bookings`), service functions (`recordPayment()`), and table names, so a reader can search the code.
- **Status flows** (booking, payment, application) use `stateDiagram-v2`, as booking-rules.md already does.
- **Planned flows** are not drawn until their plan is built. Until then the inventory row links to the plan.

Example of the style (sign-in, from auth.md):

```mermaid
sequenceDiagram
  actor User
  participant Browser
  participant App as App (Next.js)
  participant Google
  participant DB as DB (Postgres)
  User->>Browser: Tap "Sign in"
  Browser->>App: GET /signin?callbackUrl=...
  User->>Browser: Choose Google
  Browser->>App: signInWithGoogle() server action
  App->>Google: OAuth redirect
  Google-->>App: Verified email, name, image
  App->>DB: upsertIdentityUser() (find or create, link identity)
  App->>App: Role from ADMIN_EMAILS / STAFF_EMAILS (refreshed each sign-in)
  App-->>Browser: JWT session cookie, redirect to a safe callbackUrl
  alt role is staff or admin
    Browser->>App: GET /admin (requireStaff)
  else guest
    Browser->>App: GET /account
  end
```

## How they stay true
- **Same-change rule:** a change that alters a flow updates its diagram in the same PR, like the other docs (`CLAUDE.md`). Add this to `AGENTS.md` and `docs/context/rules.md` in S1.
- **They must parse:** a check (S1) renders every `mermaid` block and fails CI on a syntax error. Candidate tools: `@mermaid-js/mermaid-cli` or the `mermaid` parser in a Vitest test. Pick whichever runs in CI without a browser download, or decide to accept a browser step.
- **They're linked to tests:** each flow file lists the `TC-` ids that cover its steps, so a missing test shows up as a gap in the flow.
- **Staleness check:** the flows index records the date each flow was last verified against the code; the monthly review lists any older than the last big change.

## Slices
| Slice | What | Depends |
|---|---|---|
| S1 | `docs/flows/` skeleton, index, conventions, the mermaid parse check, the rule in AGENTS.md; write the sign-in flow as the pilot | none |
| S2 | End user flows that are Built: booking, meals, deposit payment, late payment, manage by link, `/account` | S1 |
| S3 | Partner employee and Partner admin flows that are Built: check-in/out, desk payment, change a booking, settings, rooms and menu, notifications, audit log | S1 |
| S4 | Owner and system flows that are Built: hide or list a Partner, daily jobs, notification pipeline, payment webhook | S1 |
| S5 | Planned flows, each written in the PR that builds its plan (tenancy, roles, applications, support sessions, tap tracking, MCP, Featured, Trip plan, OTP) | each plan |
| S6 | A persona "capability map" page per persona: one table of everything they can do, linking to each flow and to the permission matrix from plan 02 | S2-S4 |

## Test cases
| TC | Case | Level |
|---|---|---|
| TC-FLOW-01 | Every `mermaid` block under `docs/` parses (CI) | unit/CI |
| TC-FLOW-02 | Every flow file is listed in `docs/flows/README.md`, and every row there points to an existing file | unit |
| TC-FLOW-03 | Every flow file names at least one source link and, for Built flows, at least one `TC-` id | unit |
| TC-FLOW-04 | After plan 02, each persona's capability map matches the permission matrix (a flow can't exist for a role that lacks the permission) | unit |

## Open questions
1. Parser for CI: mermaid-cli (needs a headless browser) or an in-process parser? Default: try the in-process parser first.
2. Should Partners (not only the Owner) get a public "how it works" version, reworded without code names? Default: later, as part of guides (plan 04).
3. Should flows be generated from code (for example from route handlers) or written by hand? Default: by hand, because the useful parts (rules, failures) are not in the code's shape.

## Done when
S1–S4 and S6 are `done`, and S5 rows are written as their plans ship. F-FLOW shows Built.
