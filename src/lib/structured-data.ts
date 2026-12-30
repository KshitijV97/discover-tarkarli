import { brand } from "@/content/brand";
import type { Guide } from "@/content/guides";
import { img } from "@/lib/images";
import { listingPath, type Listing } from "@/lib/listings";
import { formatINR, type Paise } from "@/lib/money";

/**
 * Schema.org facts for search engines and AI assistants (pure, ADR 041). Only what the page itself shows:
 * never add a rating, a price or a number here that a visitor cannot see. Partners' phone numbers stay out,
 * because calls and messages go through the counted links.
 */
export type JsonLd = Record<string, unknown>;
export interface Faq { q: string; a: string }

export const absoluteUrl = (path: string) => new URL(path, brand.url).toString();
const ORG_ID = `${brand.url}/#organization`;
const CONTEXT = { "@context": "https://schema.org" };

/** Text for a <script> tag: "<" is escaped so that what a Partner typed can never close the tag. */
export const serializeJsonLd = (data: JsonLd | JsonLd[]) => JSON.stringify(data).replace(/</g, "\\u003c");

export const organizationLd = (): JsonLd => ({
  ...CONTEXT, "@type": "Organization", "@id": ORG_ID, name: brand.name, url: brand.url, description: brand.description,
  email: brand.contactEmail, areaServed: { "@type": "Place", name: "Tarkarli and Malvan, Sindhudurg, Maharashtra, India" },
});

export const websiteLd = (): JsonLd => ({
  ...CONTEXT, "@type": "WebSite", "@id": `${brand.url}/#website`, name: brand.name, url: brand.url,
  inLanguage: ["en-IN", "mr-IN", "hi-IN"], publisher: { "@id": ORG_ID },
});

export const breadcrumbLd = (trail: { name: string; path: string }[]): JsonLd => ({
  ...CONTEXT, "@type": "BreadcrumbList",
  itemListElement: trail.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: absoluteUrl(c.path) })),
});

export const listingsLd = (name: string, listings: Listing[]): JsonLd => ({
  ...CONTEXT, "@type": "ItemList", name,
  itemListElement: listings.map((l, i) => ({ "@type": "ListItem", position: i + 1, name: l.title, url: absoluteUrl(listingPath(l)) })),
});

export const faqLd = (faqs: readonly Faq[]): JsonLd => ({
  ...CONTEXT, "@type": "FAQPage",
  mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
});

const LISTING_TYPE = { stay: "LodgingBusiness", food: "FoodEstablishment", shop: "Store", experience: "LocalBusiness" } as const;

/** One Partner. `extra` adds facts only its own page knows, such as Golden Tide's check-in time. */
export function listingLd(l: Listing, extra: JsonLd = {}): JsonLd {
  const url = absoluteUrl(listingPath(l));
  return {
    ...CONTEXT, "@type": LISTING_TYPE[l.partnerType], "@id": `${url}#business`, name: l.title, url,
    description: [l.tagline, l.summary].filter(Boolean).join(". "),
    ...(l.photos.length > 0 && { image: l.photos.map((p) => img(p, 1200)) }),
    address: { "@type": "PostalAddress", addressLocality: l.area || "Tarkarli", addressRegion: "Maharashtra", addressCountry: "IN" },
    ...(l.lat != null && l.lng != null && { geo: { "@type": "GeoCoordinates", latitude: l.lat, longitude: l.lng } }),
    ...(l.mapsUrl && { hasMap: l.mapsUrl }),
    ...(l.priceFrom != null && { priceRange: priceRange(l.priceFrom, l.partnerType === "stay") }),
    ...(l.partnerType === "stay" && l.roomCount != null && { numberOfRooms: l.roomCount }),
    ...(l.partnerType === "stay" && l.highlights.length > 0 && {
      amenityFeature: l.highlights.map((name) => ({ "@type": "LocationFeatureSpecification", name, value: true })),
    }),
    ...extra,
  };
}

const priceRange = (p: Paise, perNight: boolean) => `From ${formatINR(p)}${perNight ? " per night" : ""}`;

export const guideLd = (g: Guide): JsonLd => ({
  ...CONTEXT, "@type": "Article", headline: g.title, description: g.description, url: absoluteUrl(`/guides/${g.slug}`),
  mainEntityOfPage: absoluteUrl(`/guides/${g.slug}`), datePublished: g.published, dateModified: g.updated, inLanguage: "en-IN",
  image: absoluteUrl("/opengraph-image"), author: { "@id": ORG_ID, "@type": "Organization", name: brand.name, url: brand.url }, publisher: { "@id": ORG_ID, "@type": "Organization", name: brand.name },
  citation: g.sources.map((s) => s.url),
});
