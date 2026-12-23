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
    "Stays, food and experiences on the Tarkarli and Malvan coast, from homestays and hotels run by local families. Talk to your host directly.",
  /** Summary of Partner #1 alone, for its own page. */
  propertyDescription:
    "A six-room, pet-friendly beachfront homestay on the Tarkarli coast, with a Konkan kitchen and breakfast included every morning.",
  /** Small eyebrow above the name on the share image. */
  region: "Tarkarli · Malvan",
  /** Short line shown under the name on the share image. */
  shareTagline: "Golden Tide Retreat · beachfront homestay on the Konkan coast",
  /** Production origin. Link previews need absolute URLs, so this is fixed rather than read from env. */
  url: "https://discovertarkarli.com",
  /** Where people write to the site itself, for example about their data. Not a Partner's contact. */
  contactEmail: "goldentideretreat@gmail.com",
  locale: "en_IN",
} as const;
