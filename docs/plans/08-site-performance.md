# 08 · Site performance

> **Status: Ready.** Found in a code review on 2026-11-29 (nothing was measured on the live site, so slice 1 measures first). Vocabulary: [GLOSSARY.md](../../GLOSSARY.md). Standing rules: [README.md](README.md#standing-rules-for-every-slice).

## Problem
Public pages feel slow, mostly for guests in India. Causes found in the code, biggest first:

1. **Nothing is cached.** `src/app/layout.tsx` calls `getSessionUser()` (reads cookies), which makes every route dynamic. `src/app/page.tsx` adds `force-dynamic`. Each home visit re-renders on the server and runs the theme, settings (twice), rooms and menu queries.
2. **Distance.** `vercel.json` pins functions to `hnd1` (Tokyo) and the database and photo storage are in Supabase Tokyo. Guests are in India, so every HTML and image request pays an intercontinental round trip. `docs/region-migration.md` is also stale (it says Montreal).
3. **Render-blocking fonts.** `theme.fonts.stylesheetUrl` loads Google Fonts through a plain `<link rel="stylesheet">` in `<head>`.
4. **Heavy hero.** `HeroCarousel` is a client component (framer-motion `AnimatePresence`, drag, Ken Burns) that preloads the next 1800px slide straight away. The first image has no priority hint and the others compete with it.
5. **JS weight.** framer-motion ships on every page through `MotionProvider` and the `fx` primitives.

## Goal and budgets (defaults, change in slice 1 if the baseline says otherwise)
On a mid-range phone on 4G from Mumbai, home page: **LCP ≤ 2.5 s**, **TTFB ≤ 600 ms** (cached), **First Load JS ≤ 150 kB**, **CLS ≤ 0.1**. Public pages are static or ISR; only per-user pages (`/account`, `/admin`, `/book` with a live hold, `/booking/*`) stay dynamic.

## Constraints
- **Portable.** Use plain Next.js features that work self-hosted (`next/font`, `unstable_cache`, `revalidate`, `revalidateTag`). No Vercel-only APIs.
- **Golden Tide Retreat must keep working.** Admin edits to settings, rooms, menu and theme must show on the public site within seconds (tag invalidation), not after a redeploy.
- **Tenancy-ready.** Cache keys and tags include `partner_id` once plan 01 lands. Until then use a single `default` partner key, so plan 01 changes one place.
- Motion still respects reduced motion; styling still uses theme tokens only.

## Quick wins already shipped (PR perf/fonts-hero-settings-dedupe)
S2 (fonts via `next/font`), the deferred next-slide preload from S3, and the `cache()` dedupe of `getSettings` from S4. Not yet measured: do S1 before and after if you want numbers. Build data point from 2026-11-29: First Load JS for `/` is **172 kB** and every route in the `next build` table is `ƒ` (dynamic), which confirms cause 1.

## Slices

| # | Slice | Depends on | Status |
|---|---|---|---|
| S1 | Baseline and budgets | none | todo |
| S2 | Self-hosted fonts | none | done; follow-up: fonts now come from `@fontsource-variable/{inter,fraunces}` through `next/font/local`, because `next/font/google` failed CI builds when Google returned an unexpected font URL |
| S3 | Cheaper hero | none | doing: next-slide preload deferred (in review); LCP-image and CLS work remain |
| S4 | Cached public reads (tags) | none | doing: per-request `getSettings` dedupe (in review); tagged cache remains |
| S5 | Static or ISR public pages | S4 | todo |
| S6 | JS diet | S5 | todo |
| S7 | Static-route regression guard | S5 | todo |
| S8 | Region and photo CDN | owner O-7 for the region part | todo |

### S1 · Baseline and budgets
- Run Lighthouse (mobile, throttled 4G) against production and a local `npm run build && npm start`, three runs each, for `/`, `/book`, `/food`. Record LCP, TTFB, CLS, total transfer and First Load JS from the `next build` table.
- Write the numbers and the budgets above to a new `docs/performance.md`. Add a short "how to re-measure" section (exact commands).
- Test cases: none (documentation slice). Done when `docs/performance.md` has a before table.

### S2 · Self-hosted fonts
- Replace the Google Fonts `<link>` with `next/font/google` for Fraunces and Inter (`display: swap`, subset `latin`, only the used weights). `next/font` downloads at build time and serves from our own origin, so there is no third-party connection.
- Keep `theme.fonts.stylesheetUrl` as an optional override for a Partner that wants a different webfont. The default theme leaves it empty and uses the CSS variables `next/font` provides. Update `themeToCss` and `docs/design-system.md` to match.
- Test cases: `TC-PERF-01` the rendered `<head>` has no `fonts.googleapis.com` request for the default theme; `TC-PERF-02` `themeToCss` still emits the font family tokens; `TC-PERF-03` an override `stylesheetUrl` still renders its `<link>`.

### S3 · Cheaper hero
- First slide: server-rendered `<img>` with `fetchPriority="high"` and no entrance animation, so it can paint as LCP before any JS runs. Do not lazy-load it.
- Slides 2 onwards load only after the page's `load` event plus a short idle delay, and the "preload next" link is replaced by creating the `Image` for the next slide only when the current one is shown.
- Ken Burns stays but is skipped under reduced motion (check it already is).
- Reserve the hero's height in CSS so CLS stays 0.
- Test cases: `TC-PERF-04` first slide markup is present in the server HTML with `fetchPriority="high"`; `TC-PERF-05` no `<link rel="preload">` for slide 2 on first render; `TC-PERF-06` reduced motion disables the zoom.

### S4 · Cached public reads
- Add one small cache helper in `src/lib/server/cache.ts` wrapping `unstable_cache` with a tag scheme: `settings`, `theme`, `rooms`, `menu` (later `partner:{id}:…`). Make `getSettings`, `getThemeOverride`, `listActiveRooms` and `listActiveMenuItems` go through it, with a revalidate fallback of 300 s.
- Wrap per-request repeats in React `cache()` so the layout and the page share one settings read.
- Every admin write that changes these (settings, theme, rooms, menu, photos) calls `revalidateTag`. List the write paths in the PR so none is missed.
- Test cases (integration): `TC-PERF-07` second read inside the window does not hit the database; `TC-PERF-08` an admin settings save invalidates `settings` and `theme`; `TC-PERF-09` room and menu edits invalidate their tags; `TC-PERF-10` availability and prices are never served from this cache (booking reads stay uncached).

### S5 · Static or ISR public pages
- Take the session out of the root layout. The `Header` renders a signed-out shell on the server and fills in the user client-side from the existing Auth.js session endpoint (small client component, no layout-level `cookies()` call).
- Remove `force-dynamic` from `src/app/page.tsx`; use `export const revalidate = 300` plus the S4 tags. The hero booking form's "today" default is computed in the browser, not in the server render.
- Check every public page (`/`, `/food`, and any content or marketing route) for a hidden dynamic trigger (`cookies()`, `headers()`, `searchParams` use) and fix or accept it, noting which in the PR.
- Per-user routes keep calling `requireUser()` and stay dynamic.
- Test cases: `TC-PERF-11` `/` is prerendered (see S7); `TC-PERF-12` a signed-in visitor sees their name in the header after hydration; `TC-PERF-13` a signed-out visitor sees "Sign in"; `TC-PERF-14` `/account` still redirects when signed out; `TC-PERF-15` the date picker defaults to today in the property timezone.

### S6 · JS diet
- Switch framer-motion to `LazyMotion` with `domAnimation` and `m.*` components in the `fx` primitives, so only the features used are shipped.
- Make below-the-fold interactive pieces (`Carousel`, `Marquee`, `TiltCard`, `SpotlightCard`) load with `next/dynamic`, and keep purely presentational sections as server components. Remove `"use client"` where nothing needs it.
- Re-run the S1 measurement. Done when First Load JS for `/` meets the budget, or the PR states the new number and why.
- Test cases: `TC-PERF-16` reduced-motion behaviour unchanged across all `fx` primitives (existing tests keep passing); `TC-PERF-17` build output for `/` is at or under the agreed First Load JS budget (checked in S7's script).

### S7 · Static-route regression guard
- Add `scripts/check-static-routes.mjs`: after `npm run build`, parse `.next/prerender-manifest.json` and fail if any route on a short allowlist (`/`, `/food`) is not prerendered, or if First Load JS for `/` exceeds the budget from `docs/performance.md`.
- Run it in CI after the build step, and add it to `docs/testing/` as the check for `TC-PERF-11` and `TC-PERF-17`.
- Test cases: `TC-PERF-18` the script fails on a route forced dynamic (verified once by hand in the PR).

### S8 · Region and photo CDN
- **Owner step (O-7):** follow [region-migration.md](../region-migration.md) to move Supabase to Mumbai, then set `vercel.json` `regions` to `["bom1"]`. An agent updates the doc (it still says Montreal; the config says `hnd1`) but does not touch the Supabase project.
- **Photo CDN (agent):** the media base is already switchable with `NEXT_PUBLIC_MEDIA_BASE_URL`. Put a CDN with Indian edges in front of the storage bucket (for example Cloudflare, owner sets up the account) and point the variable at it. Make `scripts/site-photos.mjs` upload with `Cache-Control: public, max-age=31536000, immutable` (slugs are versioned by width, so a changed photo needs a new slug; document this).
- Test cases: `TC-PERF-19` the upload script sets the long-cache header; `TC-PERF-20` `img()` output is unchanged when the env var is unset.
- Done when the S1 table is re-run and the after numbers are in `docs/performance.md`.

## Open questions
None blocking. Defaults chosen: budgets above; 300 s fallback revalidate; Cloudflare as the CDN suggestion (owner may pick another).

## Docs to update across the plan
`docs/performance.md` (new), `docs/architecture.md` (caching and rendering model), `docs/design-system.md` (fonts), `docs/region-migration.md`, `docs/testing/` (TC-PERF rows), `CLAUDE.md` Status line.
