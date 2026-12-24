import { getT } from "@/lib/server/i18n";
import type { Metadata } from "next";
import { brand } from "@/content/brand";
import { pageMetadata } from "@/lib/seo";
import { listActiveRooms } from "@/lib/server/rooms-repo";
import { listActiveMenuItems } from "@/lib/server/menu-repo";
import { notFound } from "next/navigation";
import { isPartnerActive } from "@/lib/server/platform-partners-repo";
import { getSettings } from "@/lib/server/settings-repo";
import { groupByType } from "@/lib/booking/room-types";
import { todayInTz } from "@/lib/dates";
import { ViewBeacon } from "@/components/discover/ViewBeacon";
import { Hero } from "@/components/home/Hero";
import { RoomsShowcase } from "@/components/home/RoomsShowcase";
import { Experiences, FinalCta, Gallery, HowItWorks, Kitchen, PetFriendly, SectionHeading, Stats } from "@/components/home/sections";

export const metadata: Metadata = pageMetadata({ title: brand.property, description: brand.propertyDescription, path: "/stays/golden-tide-retreat" });
export const dynamic = "force-dynamic";

export default async function GoldenTidePage() {
  if (!(await isPartnerActive("golden-tide-retreat"))) notFound();
  const t = getT();
  const [rooms, menu, settings] = await Promise.all([listActiveRooms(), listActiveMenuItems(), getSettings()]);
  return (
    <>
      <ViewBeacon slug="golden-tide-retreat" />
      <Hero today={todayInTz(settings.property.timezone)} />
      <Stats />
      <section id="rooms" className="scroll-mt-20 pb-20 md:pb-28">
        <div className="container-page">
          <SectionHeading eyebrow={t("Rooms")} title={t("Choose your room")} body={t("All with air-conditioning, fresh linen, and breakfast included. Swipe to explore.")} />
          <RoomsShowcase rooms={groupByType(rooms)} />
        </div>
      </section>
      <Experiences />
      <Kitchen menu={menu} />
      <PetFriendly />
      <Gallery />
      <HowItWorks />
      <FinalCta />
    </>
  );
}
