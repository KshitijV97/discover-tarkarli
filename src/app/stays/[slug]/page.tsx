import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ListingPage } from "@/components/discover/ListingPage";
import { listingMetadata } from "@/lib/seo";
import { getPublishedStayBySlug } from "@/lib/server/platform-listings-repo";

export const dynamic = "force-dynamic";

type Props = { params: { slug: string } };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const l = await getPublishedStayBySlug(params.slug);
  if (!l) return {};
  return listingMetadata(l);
}

export default async function StayPage({ params }: Props) {
  const l = await getPublishedStayBySlug(params.slug);
  if (!l) notFound();
  return <ListingPage listing={l} />;
}
