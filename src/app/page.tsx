import type { Metadata } from "next";
import { brand } from "@/content/brand";
import { pageMetadata } from "@/lib/seo";
import { listPublishedListings } from "@/lib/server/platform-listings-repo";
import { Experiences } from "@/components/home/sections";
import { DiscoverHero, FoodTeaser, StaysSection, WhyDirect } from "@/components/discover/sections";

export const metadata: Metadata = pageMetadata({ description: brand.description, path: "/" });
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const stays = await listPublishedListings("stay");
  return (
    <>
      <DiscoverHero />
      <StaysSection stays={stays} />
      <Experiences />
      <FoodTeaser />
      <WhyDirect />
    </>
  );
}
