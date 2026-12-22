import type { Metadata } from "next";
import { brand } from "@/content/brand";
import { pageMetadata } from "@/lib/seo";
import { listPublishedListings } from "@/lib/server/platform-listings-repo";
import { Experiences } from "@/components/home/sections";
import { DiscoverHero, FoodTeaser, ListYourBusiness, LocalSection, StaysSection, WhyDirect } from "@/components/discover/sections";

export const metadata: Metadata = pageMetadata({ description: brand.description, path: "/" });
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [stays, local] = await Promise.all([listPublishedListings("stay"), listPublishedListings("food", "shop", "experience")]);
  return (
    <>
      <DiscoverHero />
      <StaysSection stays={stays} />
      <Experiences />
      <LocalSection listings={local} />
      <FoodTeaser />
      <WhyDirect />
      <ListYourBusiness />
    </>
  );
}
