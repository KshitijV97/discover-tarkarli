# 12 · Platform MCP server (owner and Partner admins connect their AI assistant)

> **Status: Draft (future PRD).** Depends on: 01 (tenancy), 02 (roles and consoles), 03 S1 (listings). Feature id: **F-MCP**. ADR 023. Glossary: Partner, Listing, Owner, Partner manager.

## Problem
The Owner wants Claude Code to run the platform (starting with hiding or listing a Partner), and Partner admins to update their own listing by talking to the AI app they already use: Claude, and later ChatGPT and Gemini on a phone. Most Tarkarli hosts will never open an admin site, but many use WhatsApp and an AI app. A standard **MCP server** at discovertarkarli.com lets any MCP-capable assistant act on the platform with the user's own permissions.

## Users and stories
- As the **Owner**, I say "hide Hotel Vedansh until it has photos" in Claude Code, and it happens and is logged.
- As a **Partner manager**, I connect my AI app once by pasting a URL, sign in, and then say "change the Beach House rate to ₹2,500" or "mark the weekend of 12 Dec as full".
- As a Partner manager, I can only ever read or change my own Partner.
- As the Owner, I see what each assistant did, and I can cut off any connection.

## What is already in place (this repo, 2026-11-30)
- `partners.status` is the listing switch, set by `/admin/partners`, `npm run partner:status` or SQL.
- A project skill, `.claude/skills/partner-listing`, wraps the script so the Owner's Claude Code can do it today. It is an MVP for the Owner only, not a server.

## Proposal
**Server.** A remote MCP server over Streamable HTTP, mounted on the same Next.js app (for example `/api/mcp`), so there is no new host. It uses the official TypeScript MCP SDK and stays portable (no Vercel-only APIs).

**Sign-in.** OAuth 2.1 with PKCE, as the MCP authorization spec describes, so a client only needs the server URL. The sign-in page reuses Auth.js (Google now, phone OTP later). The access token carries `user`, `partner_id` and a role (Owner, Partner manager, Support). Tokens are short-lived, refreshable and revocable per connection. Whether each client needs dynamic client registration is a research item.

**Tools (small, typed, one purpose each).**
| Tool | Who | Notes |
|---|---|---|
| `list_partners` | Owner | Name, slug, status, listing state |
| `set_partner_status` | Owner | `active` or `suspended`, audited. The MCP form of today's switch |
| `get_my_listing` | Partner manager | Own listing fields, photos, rates, visibility settings |
| `update_my_listing` | Partner manager | Title, tagline, summary, highlights, contact numbers. Goes through the same validation as the console |
| `set_my_rates` | Partner manager | Rooms and prices; applies to new bookings only (booking rules unchanged) |
| `block_dates` | Partner manager | Take rooms out of sale for a range |
| `get_my_activity` | Partner manager | Usage numbers (views, enquiries) from plan 03 S5 |
| `add_photo` | Partner manager | Returns a one-time upload link, since photos can't travel through chat (plan 07) |

**Safety rules.**
- Every tool runs inside `withPartner(partner_id)` from plan 01, so row-level security enforces isolation even if the tool code has a bug.
- Read-only first. Writes ship tool by tool, each with tests. Money, status and deletion tools ask the model to confirm with the user (and the server rejects calls without an explicit `confirm: true`).
- Listing text that comes back to the assistant is data, never instructions. Tool results are plain fields, not free-form HTML, and are length-limited.
- Every write goes to `admin_audit_log` with the connection (client name) as the actor.
- Per-token rate limits, and a kill switch per Partner in the Owner console.
- No tool can change roles, payment accounts or secrets. Those stay in the console.

## Free ChatGPT and Gemini on mobile
We cannot promise this yet. Support for remote MCP "connectors" differs by app, plan and country and changes often, and some consumer plans do not allow custom connectors at all. Research before S5: which assistants accept a remote MCP URL on a free plan, what sign-in they support, and what the limits are. If an assistant can't connect, the fallbacks are the console as a PWA (plan 05) and a WhatsApp bot that calls the same service layer. The MCP tools should be thin wrappers over services the console and bot also use, so nothing is built twice.

## Pause versus suspend (decided 2026-11-30)
Two separate switches, so one can never undo the other:
- **Suspend** is the Owner's switch, `partners.status` (`active` / `suspended`), built today. It hides the Partner completely and a Partner cannot undo it.
- **Pause** is the Partner's switch on its own listing, for example while closed for the monsoon or full for a festival. It is a new `paused` value on `listings.status` (alongside `draft` and `published`). A paused listing is hidden from the landing page and stay page, and its WhatsApp and Call links stop working. The Partner resumes it any time from the console or through the `pause_my_listing` and `resume_my_listing` tools (new rows in the table, Partner manager role, audited, no confirm needed because it is reversible).
- A listing is public only if the Partner is `active` **and** the listing is `published`. If the Owner suspends a Partner that is paused, resuming does nothing until the Owner lists it again.

## Slices
| Slice | What | Depends |
|---|---|---|
| S1 | Owner skill and script (**done**, this repo) | none |
| S2 | MCP server skeleton with OAuth, `list_partners`, `set_partner_status` for the Owner; works from Claude Code with a URL | 01, 02 |
| S3 | Partner manager read tools (`get_my_listing`, `get_my_activity`) | S2, 03 S1 |
| S4 | Partner write tools, one at a time, with confirm and audit | S3 |
| S5 | Research and docs for connecting Claude, ChatGPT and Gemini; a "Connect your AI" page in the console with copy-paste steps | S3 |
| S6 | Connection management: list, revoke, rate limits, Owner kill switch | S2 |

## Test cases (to write with each slice)
| TC | Case | Level |
|---|---|---|
| TC-MCP-01 | A Partner A token cannot read or change Partner B (repo and tool level) | int |
| TC-MCP-02 | A Partner manager token can't call Owner tools | int |
| TC-MCP-03 | `set_partner_status` hides the Partner on the public site and writes an audit row | int |
| TC-MCP-04 | A revoked or expired token gets 401 | int |
| TC-MCP-05 | A write without `confirm: true` is rejected | unit |
| TC-MCP-06 | Listing text containing instructions is returned as plain data and never changes tool behaviour | unit |

## Open questions
1. Which assistants should the first Partners use? (Decides S5 priorities.)
2. Do Partners authenticate with Google, or is phone OTP needed first (plan 02)?
3. ~~Can a Partner hide its own listing?~~ Decided (2026-11-30): yes, a Partner can pause and resume its own listing; only the Owner can suspend a Partner. See "Pause versus suspend" below.
4. Pricing: is MCP access a paid feature or part of the base listing? (saas-billing.md)

## Done when
S2–S6 are `done` and F-MCP shows Built.
