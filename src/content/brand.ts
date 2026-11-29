/**
 * Public brand identity: the one place for the site name, tagline and
 * production URL used in page titles, link previews and the share image.
 * `name` is the site (Discover Tarkarli); `property` is Partner #1, used where
 * copy means the homestay itself.
 */
export const brand = {
  /** The name visitors see in titles and link previews. */
  name: "Discover Tarkarli",
  /** The homestay, Partner #1. Used in copy that means the property, not the site. */
  property: "Golden Tide Retreat",
  /** One-line summary for search results and link previews. */
  description:
    "A six-room, pet-friendly beachfront homestay on the Tarkarli coast, with a Konkan kitchen and breakfast included every morning.",
  /** Small eyebrow above the name on the share image. */
  region: "Tarkarli · Malvan",
  /** Short line shown under the name on the share image. */
  shareTagline: "Golden Tide Retreat · beachfront homestay on the Konkan coast",
  /** Production origin. Link previews need absolute URLs, so this is fixed rather than read from env. */
  url: "https://discovertarkarli.com",
  locale: "en_IN",
} as const;
