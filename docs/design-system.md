# Design system

## Tokens
`src/theme/theme.config.ts` is the single source of truth:

| Group | Tokens |
|---|---|
| `colors` | background, surface, surfaceMuted, border, foreground, muted, primary (ocean), primaryForeground, primarySoft, accent (sunset orange), accentForeground, gold, success, warning, danger, veg, nonVeg |
| `fonts` | heading (Fraunces), body (Inter), both served from our own origin by `next/font/local` in `app/layout.tsx`, from the `@fontsource-variable/*` npm packages (SIL OFL; the build makes no Google request); `stylesheetUrl` is an optional extra webfont CSS for a theme override (default empty) |
| `radius` | sm, md, card, pill |
| `spacing` | gutter, gutterDesktop, section, maxWidth |
| `shadow` | card, raised |

## How it's wired
1. `app/layout.tsx` merges `defaultTheme` with the optional `settings.theme` row and injects `:root { --color-primary: 14 110 140; --radius-card: 1rem; … }` (`src/lib/theme.ts`).
2. `tailwind.config.ts` maps utilities to those variables: `bg-primary`, `text-muted`, `border-border`, `rounded-card`, `font-heading`, `px-gutter`, `shadow-card`, `max-w-content`. Colours are stored as RGB channels so opacity modifiers work (`bg-primary/20`).
3. Components use **only** these semantic utilities — never raw hex values or Tailwind palette colours (`bg-blue-500`).

## Changing the theme
- **In code** (versioned): edit `theme.config.ts`.
- **At runtime** (no deploy): **`/admin/settings/theme`** (admin only). Colour pickers for every colour token, a card-corner preset, a live preview, and a readability panel (WCAG contrast). It stores only the values that differ from `theme.config.ts` in the `settings.theme` row, and **Reset to default** deletes the row.
  - Colours must be `#RRGGBB` and the corner radius comes from a fixed list (`src/lib/admin/theme-form.ts`), because theme values are written into the page's `<style>`.
  - Unreadable text (for example body text below 4.5:1, button text below 2.5:1) can't be saved; low but usable contrast shows a warning.
  - `mergeTheme()` (`src/lib/theme.ts`) also ignores any stored value that isn't a plain colour or length, so a hand-edited row can't inject CSS.
- **Known contrast issue (owner to decide):** the default white text on the orange accent (`#E8793A`, the "Book a stay" button) is 2.9:1, below the 3:1 minimum for large text. A darker orange would fix it; brand colours are the owner's call.

## Adding a token
1. Add it to `theme.config.ts`.
2. Colours are mapped to Tailwind automatically (camelCase → kebab-case: `surfaceMuted` → `bg-surface-muted`). Radius/spacing/shadow need a line in `tailwind.config.ts`.

## Motion & effects (`src/components/fx`)
Original components in the spirit of modern animated UI kits, built on **framer-motion** and **Embla**. All of them respect `prefers-reduced-motion` (via `MotionProvider` plus a global CSS rule).

| Component | Effect | Use |
|---|---|---|
| `HeroCarousel` | Crossfading full-bleed slideshow, Ken Burns zoom, swipe, progress dots | Home hero |
| `Carousel` / `PhotoCarousel` | Draggable carousel with autoplay, arrows and dots / in-card photo swiper | Rooms, booking room cards |
| `TextReveal` | Words resolve from blur, staggered | Headlines |
| `Reveal`, `RevealGroup`/`RevealItem` | Fade + lift + unblur on scroll, staggered | Sections |
| `SpotlightCard` | Radial glow follows the cursor | Bento cards |
| `TiltCard` | 3D tilt toward the cursor (mouse only) | Room cards |
| `ShimmerButton` | Rotating gradient border + sheen (CSS only) | Primary CTAs |
| `Marquee` | Infinite scroller, pauses on hover (CSS only) | Menu, gallery |
| `Aurora` | Drifting blurred colour fields (CSS only) | Dark sections |
| `ParallaxImage` | Image drifts against scroll | Kitchen |
| `AnimatedNumber` | Tweened numbers / count-up in view | Stats, totals |
| `SuccessCheck` | Self-drawing check mark | Booking confirmation |

Keyframes live in `tailwind.config.ts` (`marquee`, `aurora`, `kenburns`, `shimmer`, …).

## Content & images
- Marketing copy and photos: `src/content/site.ts`. `photo(slug)` is the owner's own photography; `unsplash(id)` marks a stock placeholder still waiting for a real photo (only the snorkelling card now). Room photos live in `rooms.photos`.
- **Adding or replacing a site photo**: put the original in `photos/` (gitignored, never committed), add a line to `MANIFEST` in `scripts/site-photos.mjs` (slug, file, optional crop to hide number plates or faces), run `npm run photos:upload`, then use `photo("<slug>")` in `site.ts`. The script auto-rotates, strips EXIF/GPS, writes WebP at 800/1200/1800/2400px (plus a 1600px `<slug>.webp`) and uploads to the public `site-photos` bucket in Supabase Storage via the REST API. It needs `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`. `--out <dir>` writes the files locally instead of uploading. `--only a,b` limits it to some slugs.
- Room photos (`rooms/…` entries in the manifest) go through the same bucket; `db/migrations/0006_real_room_photos.sql` swapped them in for the Unsplash placeholders on rooms nobody had edited. Change a room's photos via `/admin/rooms`. Partner owners upload **listing** photos at `/console/<slug>/photos` (ADR 034); uploading **room** photos from the admin is still planned ([plan 07](roadmap.md)).
- `img(src, width)` / `srcSet(src)` in `src/lib/images.ts` resize Unsplash URLs on the fly, pick the right pre-sized file for `photo()` URLs, and pass other hosts through. Plain `<img>` is used on purpose (no image-optimisation dependency). To move photos off Supabase, copy the bucket and set `NEXT_PUBLIC_MEDIA_BASE_URL`.

## UI conventions
- Mobile-first; `lg:` (≥1024px) adds sidebars. Touch targets ≥ 44px (`min-h-11`).
- Page width: `.container-page` (max-width + gutters).
- Primitives in `src/components/ui`: `Button` (primary / accent / secondary / outline / ghost), `Card`, `Field`, `Stepper`, `WhatsAppLink`.
- Money via `formatINR()`, dates via `formatDate()` — never format inline.

## Copy, branding and link previews

### Where the copy lives
The privacy policy is `src/content/privacy.ts`: update it with any change to what the site collects, shares or keeps. Public copy is in `src/content/site.ts`: hero badges (`badges`), pet-friendly section (`pets`), local food page and dish list (`localFood`), the cancellation and pet policy (`policies`, shown at `/stays/golden-tide-retreat/policies`), and the kitchen and gallery text. Change copy there, not in components.

Room descriptions and amenities are in the database (`rooms`). "Air-conditioned" comes from the `AC` amenity on each room, so keep it there when you edit rooms.

### Branding pillars
- **Pet friendly:** hero badge, the `#pets` section on the home page, and a nav link.
- **Air-conditioned rooms:** hero badge and the rooms section. All six seeded rooms list `AC`.
- **Konkan food:** the `/food` page (modak, ghavne, shirwale, patholi, kombdi vade, surmai curry), Solkadhi as the signature drink, and a link from the kitchen section.

### Local dishes are marketing content, not menu rows
Dishes on `/food` come from `site.localFood.dishes`, not from `menu_items`. The menu table holds priced items, and no prices for these dishes are confirmed yet. When prices are confirmed, add the dishes to `menu_items` (category "Konkan") so they show in the kitchen marquee and in admin.

Dishes are made to order. There is no dish-level ordering flow yet: guests ask when they book, or call the property. A la carte ordering is on the roadmap.

### Site name and link previews
The public name, description, share-image text and production URL live in `src/content/brand.ts`. Titles, Open Graph and Twitter tags are built from it in `src/lib/seo.ts`: the root layout uses `rootMetadata`, and public pages call `pageMetadata({ title, description, path })` to get their own title, description and canonical URL. Listing pages call `listingMetadata(listing)`, which adds what it is, where, and its first photo. Descriptions are cut at 160 characters. Search visibility is described in [functional.md](functional.md#search-and-ai-visibility). Private pages (`/account`, `/booking/[token]`, `/admin`, `/signin`) keep `robots: noindex`.

The share image (`/opengraph-image`, 1200×630 PNG, about 60 KB) is drawn at build time by `src/app/opengraph-image.tsx` with the built-in `next/og` renderer, using theme colours and the brand name. It uses no photo because no property photo is committed to the repo (see below). Page titles and link previews use the site name, **Discover Tarkarli** (`brand.name`); copy that means the homestay uses `brand.property` (Golden Tide Retreat). To rename either or move to a new domain, edit `brand.ts`; the tags and the image follow. Check with `TC-UI-08`.

### Photos folder
`/photos/` (repo root) holds the owner's own property and pet photos. It is in `.gitignore` and `.vercelignore`, so the files are neither committed nor deployed. To use them on the site, host them somewhere public (for example Supabase Storage) and point `site.ts` or `rooms.photos` at the URLs. `src/lib/images.ts` passes non-Unsplash URLs through unchanged.
