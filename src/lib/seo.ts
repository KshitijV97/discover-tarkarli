import type { Metadata } from "next";
import { brand } from "@/content/brand";
import { img } from "@/lib/images";
import { listingPath, type Listing } from "@/lib/listings";

/** Share image served by src/app/opengraph-image.tsx. */
export const shareImage = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: `${brand.name}: ${brand.shareTagline}`,
} as const;

/** Site-wide defaults for the root layout. Pages add their own via `pageMetadata`. */
export const rootMetadata: Metadata = {
  metadataBase: new URL(brand.url),
  title: { default: brand.name, template: `%s · ${brand.name}` },
  description: brand.description,
  applicationName: brand.name,
  // Google Search Console ownership check (renders the google-site-verification meta tag).
  verification: { google: "mB-qDCAhVQJMzB2257v-WeGv5mjpOV0vn3ALuzVaE1w" },
  openGraph: {
    type: "website",
    siteName: brand.name,
    locale: brand.locale,
    title: brand.name,
    description: brand.description,
    url: "/",
    images: [shareImage],
  },
  twitter: {
    card: "summary_large_image",
    title: brand.name,
    description: brand.description,
    images: [{ url: shareImage.url, alt: shareImage.alt }],
  },
};

/** Search results show about 160 characters, so a longer text ends at a whole word. */
function clip(text: string, max = 160): string {
  const s = text.replace(/\s+/g, " ").trim();
  return s.length <= max ? s : `${s.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
}

const KIND = { stay: "stay", food: "food", shop: "shop", experience: "things to do" } as const;

/** "Hotel Vedansh, stay in Tarkarli": what it is and where, for people who do not know the name. */
export function listingMetadata(l: Listing): Metadata {
  return pageMetadata({
    title: `${l.title}, ${KIND[l.partnerType]} in ${l.area || "Tarkarli"}`,
    description: `${l.tagline}. ${l.summary}`,
    path: listingPath(l),
    image: l.photos[0] ? { url: img(l.photos[0], 1200), alt: `${l.title}, ${l.area}` } : undefined,
  });
}

/** Fixed public pages, for the sitemap. The second group belongs to Golden Tide and goes when it is hidden. */
export const publicPages = (goldenTide: boolean) => [
  "/", "/guides", "/partners", "/privacy",
  ...(goldenTide ? ["/book", "/food", "/travel-agents", "/stays/golden-tide-retreat/policies"] : []),
];

/**
 * Title, description, canonical URL and matching link-preview tags for a
 * public page. `title` omitted = the plain site name. `image` replaces the site's share image, for a listing with a photo.
 */
export function pageMetadata({ title, description: text, path, image }: { title?: string; description: string; path: string; image?: { url: string; alt: string } }): Metadata {
  const description = clip(text);
  const fullTitle = title ? `${title} · ${brand.name}` : brand.name;
  return {
    // Absolute, because the layout's template does not reach the home page, which shares its folder.
    title: { absolute: fullTitle },
    description,
    alternates: { canonical: path },
    openGraph: { ...rootMetadata.openGraph, title: fullTitle, description, url: path, ...(image && { images: [image] }) },
    twitter: { ...rootMetadata.twitter, title: fullTitle, description, ...(image && { images: [image] }) },
  };
}
