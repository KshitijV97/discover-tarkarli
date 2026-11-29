# Marketing content and branding

## Where the copy lives
Public copy is in `src/content/site.ts`: hero badges (`badges`), pet-friendly section (`pets`), local food page and dish list (`localFood`), and the kitchen and gallery text. Change copy there, not in components.

Room descriptions and amenities are in the database (`rooms`). "Air-conditioned" comes from the `AC` amenity on each room, so keep it there when you edit rooms.

## Branding pillars
- **Pet friendly:** hero badge, the `#pets` section on the home page, and a nav link.
- **Air-conditioned rooms:** hero badge and the rooms section. All six seeded rooms list `AC`.
- **Konkan food:** the `/food` page (modak, ghavne, shirwale, patholi, kombdi vade, surmai curry), Solkadhi as the signature drink, and a link from the kitchen section.

## Local dishes are marketing content, not menu rows
Dishes on `/food` come from `site.localFood.dishes`, not from `menu_items`. The menu table holds priced items, and no prices for these dishes are confirmed yet. When prices are confirmed, add the dishes to `menu_items` (category "Konkan") so they show in the kitchen marquee and in admin.

Dishes are made to order. There is no dish-level ordering flow yet: guests ask when they book, or call the property. A la carte ordering is on the roadmap.

## Site name and link previews
The public name, description, share-image text and production URL live in `src/content/brand.ts`. Titles, Open Graph and Twitter tags are built from it in `src/lib/seo.ts`: the root layout uses `rootMetadata`, and public pages call `pageMetadata({ title, description, path })` to get their own title, description and canonical URL. Private pages (`/account`, `/booking/[token]`, `/admin`, `/signin`) keep `robots: noindex`.

The share image (`/opengraph-image`, 1200×630 PNG, about 60 KB) is drawn at build time by `src/app/opengraph-image.tsx` with the built-in `next/og` renderer, using theme colours and the brand name. It uses no photo because no property photo is committed to the repo (see below). Page titles and link previews use the site name, **Discover Tarkarli** (`brand.name`); copy that means the homestay uses `brand.property` (Golden Tide Retreat). To rename either or move to a new domain, edit `brand.ts`; the tags and the image follow. Check with `TC-UI-08`.

## Photos folder
`/photos/` (repo root) holds the owner's own property and pet photos. It is in `.gitignore` and `.vercelignore`, so the files are neither committed nor deployed. To use them on the site, host them somewhere public (for example Supabase Storage) and point `site.ts` or `rooms.photos` at the URLs. `src/lib/images.ts` passes non-Unsplash URLs through unchanged.

## Owner to confirm before launch
- Pet policy: which animals (the site now says "pets", not just dogs), how many per room, any extra charge, rules on beds and the restaurant. The `pets.points` copy promises "pets welcome in every room" and walks; confirm it.
- Dish descriptions and which dishes the kitchen can actually make on order.
- Solkadhi: confirm it is offered with meals or on request, so the "signature" wording holds.
- Replace the Unsplash placeholders with real photography (see [roadmap.md](roadmap.md)).
