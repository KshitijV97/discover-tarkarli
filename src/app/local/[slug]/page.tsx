import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ListingPage } from "@/components/discover/ListingPage";
import { listingPath } from "@/lib/listings";
import { pageMetadata } from "@/lib/seo";
import { getPublishedListingBySlug } from "@/lib/server/platform-listings-repo";

export const dynamic = "force-dynamic";

type Props = { params: { slug: string } };

/** Food, shop and experience Partners. A stay has its own address, so it is not found here. */
async function load(slug: string) {
  const l = await getPublishedListingBySlug(slug);
  return l && l.partnerType !== "stay" ? l : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const l = await load(params.slug);
  if (!l) return {};
  return pageMetadata({ title: l.title, description: `${l.tagline}. ${l.summary}`, path: listingPath(l) });
}

export default async function LocalPage({ params }: Props) {
  const l = await load(params.slug);
  if (!l) notFound();
  return <ListingPage listing={l} />;
}
