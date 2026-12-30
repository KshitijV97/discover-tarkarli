import type { Metadata } from "next";
import { brand } from "@/content/brand";
import { pageMetadata } from "@/lib/seo";
import { listPublishedListings } from "@/lib/server/platform-listings-repo";
import { listingsLd, organizationLd, websiteLd } from "@/lib/structured-data";
import { JsonLd } from "@/components/seo/JsonLd";
import { Experiences } from "@/components/home/sections";
import { DiscoverHero, FoodTeaser, GuidesSection, ListYourBusiness, LocalSection, StaysSection, WhyDirect } from "@/components/discover/sections";

export const metadata: Metadata = pageMetadata({ title: "Tarkarli homestays, food and things to do", description: brand.description, path: "/" });
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [stays, local] = await Promise.all([listPublishedListings("stay"), listPublishedListings("food", "shop", "experience")]);
  return (
    <>
      <JsonLd data={[organizationLd(), websiteLd(), ...(stays.length ? [listingsLd("Places to stay in Tarkarli", stays)] : [])]} />
      <DiscoverHero />
      <StaysSection stays={stays} />
      <Experiences />
      <LocalSection listings={local} />
      <FoodTeaser />
      <GuidesSection />
      <WhyDirect />
      <ListYourBusiness />
    </>
  );
}
