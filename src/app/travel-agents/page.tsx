import type { Metadata } from "next";
import Link from "next/link";
import { FaqList } from "@/components/seo/FaqList";
import { WhatsAppLink } from "@/components/ui/WhatsAppLink";
import { brand } from "@/content/brand";
import { site } from "@/content/site";
import { groupByType } from "@/lib/booking/room-types";
import { whatsappLink } from "@/lib/listings";
import { formatINR } from "@/lib/money";
import { pageMetadata } from "@/lib/seo";
import { isPartnerActive } from "@/lib/server/platform-partners-repo";
import { listActiveRooms } from "@/lib/server/rooms-repo";
import { getSettings } from "@/lib/server/settings-repo";

export const metadata: Metadata = pageMetadata({
  title: "For travel agents: rooms in Tarkarli",
  description: `Rooms for your guests at ${brand.property}, a six-room beachfront homestay in Tarkarli. See live availability and ask for the agent rate card.`,
  path: "/travel-agents",
});
export const dynamic = "force-dynamic";

const STEPS = [
  { title: "Check the dates", body: "The booking page shows which rooms are free right now. No sign-in needed." },
  { title: "Send us the details", body: "Message or call with the dates, the number of guests, and any meals or pets." },
  { title: "We make the booking", body: "We enter it under your agency's name and send you the reference." },
  { title: "Your guests arrive", body: "We look after them from check-in. Tell us if they are celebrating something." },
];

const enquiry = "Hi, I'm a travel agent. Please send me the agent rate card for Golden Tide Retreat.";

/**
 * For agents who sell Tarkarli trips (plan 17). It shows public prices only: agent rates and commission are agreed
 * with the owner and sent on request, so never print them here. Its links are not counted as guests' taps.
 */
export default async function TravelAgentsPage() {
  // The footer links here from every page, so a hidden Golden Tide gets a short answer, not a 404.
  if (!(await isPartnerActive("golden-tide-retreat"))) {
    return (
      <div className="container-page max-w-3xl pb-16 pt-28">
        <h1 className="text-4xl font-semibold">Agent bookings are paused</h1>
        <p className="mt-4 text-lg text-muted">We are not taking bookings from travel agents right now. Please check again later.</p>
        <Link href="/#stays" className="mt-6 inline-flex min-h-11 items-center font-semibold text-primary underline">See all stays</Link>
      </div>
    );
  }
  const [rooms, { property, booking }] = await Promise.all([listActiveRooms(), getSettings()]);
  const wa = whatsappLink(property.phone, enquiry);
  const btn = "inline-flex min-h-12 items-center justify-center rounded-pill px-6 font-semibold transition";
  const faqs = [
    { q: "Do you work with travel agents?", a: "Yes. Ask us for the agent rate card. It has the rates and terms for agents." },
    { q: "How do I check availability?", a: "Open the booking page and choose the dates. It shows live availability for every room." },
    { q: "What does the room price include?", a: "An air-conditioned room, and breakfast every morning. Lunch and dinner can be added for the days your guests want." },
    { q: "What are the check-in and check-out times?", a: `Check-in is from ${booking.checkInTime} and check-out is by ${booking.checkOutTime}.` },
    { q: "Can guests bring a pet?", a: "Yes, pets are welcome in every room. Please tell us when you book." },
  ];
  return (
    <div className="container-page max-w-3xl pb-16 pt-28">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">For travel agents</p>
      <h1 className="mt-3 text-balance text-4xl font-semibold md:text-5xl">Rooms in Tarkarli for your guests</h1>
      <p className="mt-4 text-lg text-muted">{brand.property} is a beachfront homestay with {rooms.length} rooms and a Konkan kitchen. You deal directly with the people who run it.</p>
      <div className="mt-8 flex flex-wrap gap-3">
        {wa && <WhatsAppLink href={wa} className={btn}>Ask for the agent rate card</WhatsAppLink>}
        {property.phone && <a href={`tel:${property.phone}`} className={`${btn} border border-border hover:bg-surface-muted`}>Call {property.phone}</a>}
        <Link href="/book" className={`${btn} border border-border hover:bg-surface-muted`}>Check live availability</Link>
      </div>

      <section className="mt-14">
        <h2 className="text-2xl font-semibold">The rooms</h2>
        <p className="mt-2 text-sm text-muted">Public prices per night, before any tax. Agent rates are on the rate card.</p>
        <ul className="mt-4 divide-y divide-border rounded-card border border-border bg-surface shadow-card">
          {groupByType(rooms).map((r) => (
            <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 p-5">
              <span><span className="font-semibold">{r.name}</span> <span className="text-sm text-muted">{r.roomIds.length > 1 ? `${r.roomIds.length} rooms, ` : ""}up to {r.maxOccupancy} guests{r.roomIds.length > 1 ? " each" : ""}</span></span>
              <span className="font-semibold">{formatINR(r.basePrice)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-x-6 text-sm">
          <Link href="/stays/golden-tide-retreat" className="inline-flex min-h-11 items-center font-semibold text-primary underline">Photos and details</Link>
          <Link href={site.policies.path} className="inline-flex min-h-11 items-center font-semibold text-primary underline">{site.policies.title}</Link>
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-semibold">How it works</h2>
        <ol className="mt-5 grid gap-6 sm:grid-cols-2">
          {STEPS.map((s, i) => (
            <li key={s.title} className="border-l-2 border-gold pl-4">
              <h3 className="font-semibold">{i + 1}. {s.title}</h3>
              <p className="mt-1 text-sm text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-14">
        <h2 className="mb-5 text-2xl font-semibold">Questions agents ask</h2>
        <FaqList faqs={faqs} />
      </section>
      {property.email && <p className="mt-10 text-sm text-muted">Prefer email? Write to <a href={`mailto:${property.email}`} className="font-semibold text-primary underline">{property.email}</a>.</p>}
    </div>
  );
}
