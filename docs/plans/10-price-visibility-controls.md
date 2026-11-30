# 10 · Price visibility controls (Partner-editable display options)

> **Status: Draft.** Scope decided on 2026-11-30; open questions below. Vocabulary: [GLOSSARY.md](../../GLOSSARY.md) (Partner, Partner site). Why: [ADR 021](../decisions.md). Depends on tenancy ([01](01-tenancy-core.md)) and consoles ([02](02-consoles-and-roles.md)). S1 and S2 can be built before tenancy, as settings for Partner #1.

## Problem
Golden Tide Retreat wants to hide room prices on its public site. Doing that by deleting code makes it a developer task, and it would be wrong for other Partners, who want prices shown. Display choices like this belong to the Partner, not to the codebase.

## Goal
A Partner admin can switch price display on or off per surface from the console, without a developer and without a deploy. Prices are shown by default, so no existing Partner changes behaviour.

## Non-goals
- Hiding prices from the booking quote, checkout, emails, receipts or admin screens. Those always show the real amounts (see Rules).
- Changing how prices are calculated or stored. The server still recomputes every price.
- Per-room or per-item overrides (revisit after launch if asked for).
- Free-form display rules or a general feature-flag system. This is a small, fixed list of typed options.

## Options (first version)
| Setting key | Surface it controls | Default |
|---|---|---|
| `display.showRoomRates` | Per-night rate on room cards on the Partner site: home Rooms showcase and the room list on `/book` | `true` |
| `display.showMenuPrices` | Item prices on the home menu section and `/food` | `true` |

Both live in `settings` (zod group with defaults in `lib/settings.ts`), so they are per Partner once tenancy lands and need no migration.

## Rules
1. **Prices are only hidden while browsing.** Once a guest has chosen dates and rooms, the quote (room lines, GST, total, deposit) is always shown before payment. A guest never pays an amount they have not seen.
2. When room rates are hidden, the room card shows a neutral line ("Choose dates to see the price") in place of the rate. It does not leave a gap or show ₹0.
3. When rates are hidden, the card's "N nights total" line appears only after dates are chosen, because it is part of the quote.
4. Hiding a price hides it everywhere that surface renders it, including structured data (JSON-LD), Open Graph text, and `/api` responses that feed public pages. A hidden price must not leak through page source.
5. Admin pages, emails, WhatsApp messages and receipts are unaffected by these options.
6. The setting is read on the server, so the page never flashes a price and hides it later.

## Console UI
A "Display" card in the Partner console settings (next to the existing settings editors, see [docs/admin.md](../admin.md)): one labelled toggle per option, with a one-line explanation of what guests will see. Saving goes through the existing settings server action, validated with zod. Role-gated like other settings (owner, not support staff). Each save is audit-logged once plan 02 lands the audit log. Toggles are at least 44 px tall and work on a phone.

## Slices

| # | Slice | Depends on | Status |
|---|---|---|---|
| S1 | `display` settings group and a pure helper | none | todo |
| S2 | Honour the options on the public site | S1 | todo |
| S3 | Console toggles | S1, 02 (role gate; before tenancy, admin only) | todo |
| S4 | Close the leaks: structured data, OG text, public API | S2 | todo |

### S1 · Settings group and helper
Add `display: { showRoomRates: boolean, showMenuPrices: boolean }` to `lib/settings.ts`, both defaulting to `true`, falling back to the defaults on a bad stored value. Add a pure `priceVisibility(settings)` returning `{ roomRates, menuPrices }`.
Test cases: `TC-DSP-01` empty settings table gives both `true`; `TC-DSP-02` a stored `false` is honoured; `TC-DSP-03` an invalid stored value falls back to `true`.

### S2 · Honour the options on the public site
`RoomsShowcase`, `RoomCard`, the home menu section and `/food` take the visibility flags from server components and omit the price when hidden, showing the neutral line from Rule 2. The booking quote and `PriceSummary` ignore the flags.
Test cases: `TC-DSP-04` rates hidden: no rate on the home showcase or room cards; `TC-DSP-05` rates hidden: the quote after choosing dates still shows every amount; `TC-DSP-06` menu prices hidden: no price on home or `/food`; `TC-DSP-07` defaults unchanged: all prices visible; `TC-DSP-08` hidden state shows the neutral line, not ₹0.

### S3 · Console toggles
The Display card, a server action that validates and saves, and a revalidation of the public pages (or the Partner page cache tag once plan 08 S4 is in).
Test cases: `TC-DSP-09` a toggle saves and the public page reflects it without a redeploy; `TC-DSP-10` a non-owner cannot save; `TC-DSP-11` invalid input is rejected server-side.

### S4 · Close the leaks
Hidden prices are removed from JSON-LD, metadata, and any public endpoint used to render the pages.
Test cases: `TC-DSP-12` with rates hidden, the page HTML and public API responses contain no room rate; `TC-DSP-13` the booking quote endpoint still returns real totals.

## Open questions
1. Should hiding rates also offer a contact action ("Ask for a rate" via WhatsApp)? Default: **no**, only the neutral line; dates and the quote still work.
2. Hide the "from ₹X" shown on the Discover Tarkarli marketplace card for this Partner too? Default: **yes**, the marketplace reads the same option. Decided in [03](03-marketplace-front.md) when that card exists.
3. Per-room overrides? Default: **no**.

## Docs to update
`docs/configuration.md` (the new settings), `docs/admin.md` (Display card), `docs/testing/feature-catalog.md` (F-DSP row) and `manual-test-plan.md` (TC-DSP rows), the plans index, and the `CLAUDE.md` Status line when built.
