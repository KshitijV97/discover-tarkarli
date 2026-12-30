import type { MetadataRoute } from "next";
import { guidePath, guides } from "@/content/guides";
import { publicPages } from "@/lib/seo";
import { listingPath } from "@/lib/listings";
import { listPublishedListings } from "@/lib/server/platform-listings-repo";
import { absoluteUrl } from "@/lib/structured-data";

export const dynamic = "force-dynamic";

/** Every public page. A hidden or unpublished Partner drops out at once, like everywhere else. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const listings = await listPublishedListings("stay", "food", "shop", "experience");
  return [
    ...publicPages(listings.some((l) => l.partnerSlug === "golden-tide-retreat")).map((path) => ({ url: absoluteUrl(path) })),
    ...guides.map((g) => ({ url: absoluteUrl(guidePath(g)), lastModified: g.updated })),
    ...listings.map((l) => ({ url: absoluteUrl(listingPath(l)), lastModified: l.updatedAt })),
  ];
}
