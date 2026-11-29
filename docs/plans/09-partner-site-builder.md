# 09 · Partner site builder (low-code customization)

> **Status: Draft.** Scope decided on 2026-11-29; open questions below. Vocabulary: [GLOSSARY.md](../../GLOSSARY.md) (Partner, Partner site). Depends on tenancy ([01](01-tenancy-core.md)), consoles ([02](02-consoles-and-roles.md)), photo uploads ([07](07-partner-photo-uploads.md)) and the caching work in [08](08-site-performance.md).

## Problem
Marketing copy and photos for Golden Tide Retreat are hardcoded in `src/content/site.ts`. Partners need to change their own site's content and photos without a developer, but without being able to break layout, accessibility, performance or the design system.

## Decision
**A typed list of sections ("blocks") per Partner page, edited through forms, not a free-form page builder.**
- A page is an ordered list of blocks, e.g. `{ type: "hero", slides: [...] }`, `{ type: "rooms" }`, `{ type: "text_image", ... }`.
- A **block registry** maps each block type to a zod schema and a React component. Partners pick from vetted blocks only. New block types are code changes.
- Theme tokens stay as today (one theme override per Partner).
- Drafts and published copies are separate; publishing invalidates the cache tag for that Partner and page.
- Rejected for now: raw HTML or CSS, tenant-written components, free-form layout. Revisit drag-and-drop later by putting a library such as Puck on top of the same registry (S7), so the stored data does not change.

## Data model (sketch)
`partner_pages(id, partner_id, slug, draft jsonb, published jsonb, published_at, updated_by)` plus `partner_page_versions(page_id, version, content jsonb, created_at, created_by)` keeping the last N published snapshots for rollback. Blocks store photo **slugs**, never URLs. Every new table includes `partner_id` and joins the isolation suite.

## Guardrails
- Text is plain text or a small safe markdown subset; no raw HTML.
- Alt text required on every image; colours limited to theme tokens; contrast checked.
- Per-Partner media quota and upload limits (type, size), via plan 07.
- Every save is validated server-side against the block's zod schema. The client is never trusted.
- Changes are audit-logged (who, when, which page).

## Slices

| # | Slice | Depends on | Status |
|---|---|---|---|
| S1 | Block model and registry (pure) | none | todo |
| S2 | Tables, repo and seed from `site.ts` | 01 | todo |
| S3 | Render public pages from published blocks | S2, 08 S5 | todo |
| S4 | Console editor (forms, reorder, preview, publish, rollback) | S3, 02 | todo |
| S5 | Media picker on plan 07 uploads | S4, 07 | todo |
| S6 | Guardrails: sanitising, quotas, audit log | S4 | todo |
| S7 | Spike: drag-and-drop editor on the registry | S6 | todo |

### S1 · Block model and registry (pure)
Zod schemas and TypeScript types for the first blocks, taken from the current home sections: `hero`, `stats`, `rooms`, `experiences`, `kitchen`, `text_image`, `gallery`, `final_cta`. A `blockRegistry` in `src/lib/site/blocks.ts` (no I/O, importable by client and server). A `defaultHomePage()` that reproduces today's `site.ts` content as blocks.
Test cases: `TC-SITE-01` each default block passes its schema; `TC-SITE-02` unknown block type is rejected; `TC-SITE-03` missing alt text is rejected; `TC-SITE-04` `defaultHomePage()` matches the current home page order.

### S2 · Tables, repo and seed
Append-only migration for the two tables, `src/lib/server/site-pages-repo.ts`, and a seed that stores Golden Tide's default home page. Add the tables to the isolation suite.
Test cases (integration): `TC-SITE-05` Partner A cannot read or write Partner B's pages; `TC-SITE-06` publish copies draft to published and writes a version; `TC-SITE-07` rollback restores a previous version.

### S3 · Render from published blocks
`src/app/page.tsx` loads the published page for the current Partner through the S4 cache helper from plan 08, with tag `partner:{id}:page:home`, and renders blocks through the registry. Falls back to `defaultHomePage()` if no row exists, so Partner #1 never breaks. Components keep using theme tokens and the `fx` primitives.
Test cases: `TC-SITE-08` home renders identically from stored blocks and from the default; `TC-SITE-09` publish makes the change visible without a redeploy; `TC-SITE-10` an invalid stored block is skipped, not a 500.

### S4 · Console editor
In the Partner console: list of blocks, add, remove, reorder (up and down buttons first, 44 px targets, mobile first), per-block form generated from the zod schema, live preview of the draft, Publish and Rollback buttons. Role-gated by plan 02.
Test cases: `TC-SITE-11` staff without the content role cannot save; `TC-SITE-12` reorder persists; `TC-SITE-13` preview shows unpublished changes only to the editor; `TC-SITE-14` publish invalidates the page tag.

### S5 · Media picker
Block image fields choose from the Partner's uploaded photos (plan 07) or upload a new one, which produces the sized WebP set. Alt text is entered here.
Test cases: `TC-SITE-15` picker lists only the Partner's own media; `TC-SITE-16` upload without alt text is blocked.

### S6 · Guardrails
Safe-markdown rendering, quotas, contrast check on any colour choice, audit log rows for saves and publishes.
Test cases: `TC-SITE-17` script tags in text are rendered inert; `TC-SITE-18` over-quota upload is rejected; `TC-SITE-19` publish writes an audit row.

### S7 · Spike
Timeboxed: try Puck (or similar) over the registry. Output is a short findings note in `docs/research/`, not production code.

## Open questions
1. Which pages are editable first: home only, or also `/food` and an About page? Default: **home only**, then the rest.
2. Who edits: the Partner owner only, or staff too? Default: **owner and a "content" role**, decided in plan 02.
3. Are Partner pages at `/p/{slug}` or on custom domains? Decided in [03](03-marketplace-front.md) slice 6; this plan only needs the Partner resolved per request.
4. Multilingual content? Default: **English only here**; languages come in [04](04-languages-brand-guides.md).

## Docs to update
`docs/architecture.md` (block registry and rendering), `docs/admin.md` or the console doc (editor), `docs/design-system.md`, `docs/testing/` (TC-SITE rows), `GLOSSARY.md` (Block, Page version), an ADR for "typed blocks, not free-form builder", and `CLAUDE.md` Status line.
