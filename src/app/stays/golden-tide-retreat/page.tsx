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
import { FaqList } from "@/components/seo/FaqList";
import { JsonLd } from "@/components/seo/JsonLd";
import { breadcrumbLd, listingLd } from "@/lib/structured-data";
import { getPublishedStayBySlug } from "@/lib/server/platform-listings-repo";
import { ViewBeacon } from "@/components/discover/ViewBeacon";
import { Hero } from "@/components/home/Hero";
import { RoomsShowcase } from "@/components/home/RoomsShowcase";
import { Experiences, FinalCta, Gallery, HowItWorks, Kitchen, PetFriendly, SectionHeading, Stats } from "@/components/home/sections";

export const metadata: Metadata = pageMetadata({ title: `${brand.property}, beachfront homestay in Tarkarli`, description: brand.propertyDescription, path: "/stays/golden-tide-retreat" });
export const dynamic = "force-dynamic";

export default async function GoldenTidePage() {
  if (!(await isPartnerActive("golden-tide-retreat"))) notFound();
  const t = getT();
  const [rooms, menu, settings, listing] = await Promise.all([listActiveRooms(), listActiveMenuItems(), getSettings(), getPublishedStayBySlug("golden-tide-retreat")]);
  const { checkInTime, checkOutTime } = settings.booking;
  const faqs = [
    { q: t("Is Golden Tide Retreat on the beach?"), a: t("Yes. It is a beachfront homestay in Tarkarli, about 30 steps from the sea.") },
    { q: t("What does the room price include?"), a: t("An air-conditioned room, and breakfast every morning. Lunch and dinner are optional, and you can add them for the days you want.") },
    { q: t("What are the check-in and check-out times?"), a: t("Check-in is from {from} and check-out is by {until}.", { from: checkInTime, until: checkOutTime }) },
    { q: t("Can I bring my pet?"), a: t("Yes, pets are welcome in every room. Please tell us in advance that you're bringing one.") },
    { q: t("What happens if I cancel?"), a: t("Your deposit is refunded in full if you cancel 7 days or more before check-in, and by 50% if you cancel 3 to 6 days before. After that there is no refund.") },
  ];
  const prices = rooms.map((r) => r.basePrice);
  const { address, phone, email } = settings.property;
  return (
    <>
      <ViewBeacon slug="golden-tide-retreat" />
      {listing && (
        <JsonLd data={[
          listingLd({ ...listing, priceFrom: listing.priceFrom ?? (prices.length ? Math.min(...prices) : null), roomCount: rooms.length || listing.roomCount }, {
            description: brand.propertyDescription, petsAllowed: true, checkinTime: checkInTime, checkoutTime: checkOutTime,
            ...(phone && { telephone: phone }), ...(email && { email }),
            ...(address && { address: { "@type": "PostalAddress", streetAddress: address, addressLocality: "Tarkarli", addressRegion: "Maharashtra", addressCountry: "IN" } }),
          }),
          breadcrumbLd([{ name: "Home", path: "/" }, { name: brand.property, path: "/stays/golden-tide-retreat" }]),
        ]} />
      )}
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
      <section className="container-page max-w-3xl pb-20 md:pb-28">
        <SectionHeading eyebrow={t("Good to know")} title={t("Questions guests ask")} />
        <FaqList faqs={faqs} />
      </section>
      <FinalCta />
    </>
  );
}
