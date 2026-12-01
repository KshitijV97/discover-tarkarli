# Plans: turning this repo into discovertarkarli.com

> Decided in a grilling session on 2026-11-24. Words in **bold capitals** (Partner, Listing, Partner site…) are defined in [GLOSSARY.md](../../GLOSSARY.md). Why things are the way they are: [decisions.md](../decisions.md), ADRs 018 and 019.

Each plan is a **PRD plus vertical slices**. A slice is one unit of work that an agent can finish alone in one session and prove with tests.

| # | Plan | Status | Depends on |
|---|---|---|---|
| 00 | [Owner actions](00-owner-actions.md) | Ready (owner) | none |
| 01 | [Tenancy core](01-tenancy-core.md) | Ready | none |
| 02 | [Consoles, roles and support sessions](02-consoles-and-roles.md) | Draft | 01 |
| 03 | [Marketplace front](03-marketplace-front.md) | Draft | 01, 02 |
| 04 | [Languages, brand and guides](04-languages-brand-guides.md) | Draft | 03 |
| 05 | [Partner PWA with offline queue](05-partner-pwa-offline.md) | Draft | 02 |
| 06 | [Partner money: payment accounts, tax profiles, UPI, messages](06-partner-money.md) | Draft | 02, 03 |
| 07 | [Partner photo uploads from the console](07-partner-photo-uploads.md) | Draft | 02, 03 (S4) |
| 08 | [Site performance](08-site-performance.md) | Ready | none (S8 region needs owner O-7) |
| 09 | [Partner site builder (low-code customization)](09-partner-site-builder.md) | Draft | 01, 02, 07, 08 (S5) |
| 10 | [Price visibility controls (Partner-editable display options)](10-price-visibility-controls.md) | Draft | S1-S2 none; S3 needs 02 |
| 11 | [Onboard Partners #2 and #3 (Dada Vengurlekar's Beach House, Hotel Vedansh)](11-onboard-partners-2-and-3.md) | In progress (S1 built) | S1 none; S3+ need 01, 02, 03 |
| 12 | [Platform MCP server (owner and Partner admins connect their AI assistant)](12-platform-mcp-server.md) | Draft (future PRD) | 01, 02, 03 S1 |
| 13 | [WhatsApp and call tap tracking, shown to Partner admins](13-enquiry-tracking.md) | Draft (future PRD) | S1-S2 none; S3-S4 need 02 |
| 14 | [Flow documentation: sequence diagrams for every persona](14-flow-diagrams.md) | Draft (future PRD) | none |
| 15 | [Journey analytics: where visitors drop off](15-journey-analytics.md) | Draft (future PRD) | S1-S4 none; S5 needs 02 |

## Picking this up next time (owner routine)
The whole backlog is on GitHub issues. Start at **[#47 START HERE](https://github.com/KshitijV97/discover-tarkarli/issues/47)**: it has the map, the suggested order and links to every issue.

- **Labels:** `plan` (one epic per plan, with a slice checklist), `owner-decision` (open questions with defaults), `owner-action` (things only you can do), `blocked`, and `p1-next` / `p2-soon` / `p3-later`.
- **Routine:** (1) answer the owner-decision issues ("defaults ok" is a valid answer) and do the `p1-next` owner actions; (2) pick one `p1-next` plan whose blockers are closed; (3) tell Claude Code *"Implement the next `todo` slice of docs/plans/NN-….md, following docs/plans/README.md. Part of #<epic>."*; (4) review and merge the PR; Claude ticks the epic's checkbox and updates the plan and docs; (5) repeat, or stop. New ideas become new `plan` issues.
- **Keeping issues and plans in step:** the plan file is the source of truth for scope and slice status; the issue is the to-do view. Ask Claude *"Update the issues to match the plans"* after a session.

## Plan status

| Status | Meaning | Who moves it |
|---|---|---|
| **Draft** | The scope is decided, but open questions remain. Don't implement it. | The owner, through a refinement session |
| **Ready** | Every open question is answered or has a stated default, and every slice has its tests listed. Agents may start. | The owner, by editing the status line |
| **In progress** | At least one slice is done. | An agent |
| **Done** | Every slice is done, and its feature rows in the catalog show **Built**. | An agent |

Each slice also has its own status: `todo`, `doing`, `in review` (PR open), `done` (merged) or `blocked: <reason>`.

## How to refine a plan (owner)
1. Run `/mattpocock-skills:grill-with-docs docs/plans/0N-….md`. It works through the **Open questions** section, updates the plan, adds to the glossary and records ADRs.
2. Use `/mattpocock-skills:prototype` for anything you need to *see* first, such as the brand, console layouts or the offline UX.
3. Use `/mattpocock-skills:research` for facts the plan depends on, such as GST rules or Meta pricing. Findings go in `docs/research/`.
4. When the open questions are empty or have defaults you accept, change the status line to **Ready**.

## How an agent implements a slice (no supervision needed)
Hand the agent this sentence: *"Implement the next `todo` slice of docs/plans/0N-….md, following docs/plans/README.md."*

The agent then:
1. **Checks it may start.** The plan is **Ready** or **In progress**, every slice the chosen slice depends on is `done`, and it has no `owner:` blocker. If any of these fails, pick the next eligible slice, or stop and report.
2. **Marks the slice `doing`** in the plan file.
3. **Writes the test cases first.** It copies the slice's `TC-…` rows into [docs/testing/manual-test-plan.md](../testing/manual-test-plan.md) and adds the feature row to [feature-catalog.md](../testing/feature-catalog.md) if it isn't there.
4. **Builds with `/mattpocock-skills:tdd`**, red then green then refactor, one TC at a time. Test titles carry the TC id and the suite tag, e.g. `it("[sanity] TC-TEN-07 …")`. Use `*.int.test.ts` for anything Postgres must prove.
5. **Verifies.** Run `npm run typecheck && npm run lint && npm test && npm run test:integration`. For UI slices, also use the browser preview and take a screenshot at 375 px wide.
6. **Updates the docs named in the slice**, plus the glossary or an ADR if the model changed. Then marks the slice `done`.
7. **Reviews its own diff** with `/code-review` and fixes what it finds. Then it commits on a branch named `feat/plan-0N-sM-<slug>`, pushes, and opens **one PR per slice** with the TC ids and test results in the body (see [CLAUDE.md](../../CLAUDE.md#conventions)). It never merges. The owner merges, and the slice counts as `done` once merged. While its PR is open, the slice is `in review`, and slices that depend on it wait for it.

**When to stop and report instead of guessing:**
- the slice needs a decision the plan doesn't make;
- a test from an earlier slice breaks and the fix isn't obvious;
- the slice needs a secret, an account or DNS (that's the owner's job, see plan 00);
- the change would edit an applied migration.

In these cases, write `blocked: <reason>` on the slice, add the question to the plan's **Open questions**, and move on.

## Standing rules for every slice
- **Isolation is a regression group.** All `TC-TEN-*` cases must stay green from plan 01 onwards. A slice that adds a partner-owned table adds that table to the isolation suite in the same change.
- **Golden Tide Retreat must keep working.** It is Partner #1 and the canary. The existing tests are the guard.
- **Mobile first.** Every console screen is checked at 375 px with 44 px touch targets.
- **Metering hook.** Any new action that is a Usage meter (plan 03) records a Usage event in the same change.
- The invariants in [CLAUDE.md](../../CLAUDE.md#invariants-dont-break-these) still hold: paise, ISO dates, append-only migrations, `notify()` never throws, settings not constants, theme tokens only.
