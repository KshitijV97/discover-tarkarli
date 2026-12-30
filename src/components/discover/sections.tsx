import { getT } from "@/lib/server/i18n";
import Link from "next/link";
import { Aurora } from "@/components/fx/Aurora";
import { Reveal, RevealGroup, RevealItem } from "@/components/fx/Reveal";
import { ShimmerButton } from "@/components/fx/ShimmerButton";
import { SectionHeading } from "@/components/home/sections";
import { guidePath, guides } from "@/content/guides";
import type { Listing } from "@/lib/listings";
import { StayCard } from "./StayCard";

export function DiscoverHero() {
  const t = getT();
  return (
    <section className="relative isolate overflow-hidden bg-ink pb-20 pt-32 text-ink-foreground md:pb-28 md:pt-40">
      <Aurora />
      <div className="container-page relative">
        <p className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-gold">{t("Tarkarli · Malvan coast")}</p>
        <h1 className="max-w-3xl text-balance text-[2.6rem] font-semibold leading-[1.05] sm:text-6xl md:text-7xl">{t("Stay, eat and explore on the Konkan coast")}</h1>
        <p className="mt-5 max-w-xl text-base text-ink-foreground/80 md:text-lg">
          {t("Homestays and hotels run by local families, and a Konkan kitchen by the sea. Talk to your host directly.")}
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <ShimmerButton href="/#stays">{t("See places to stay")}</ShimmerButton>
          <Link href="/food" className="inline-flex min-h-12 items-center rounded-pill border border-white/30 px-6 font-semibold transition hover:bg-white/10">{t("Local food")}</Link>
        </div>
      </div>
    </section>
  );
}

export function StaysSection({ stays }: { stays: Listing[] }) {
  const t = getT();
  return (
    <section id="stays" className="container-page scroll-mt-20 py-20 md:py-28">
      <SectionHeading eyebrow={t("Stays")} title={t("Pick the kind of stay you want")} body={t("From a rustic family beach house to an air-conditioned beachfront retreat. Each one is run by its own host, who you book with directly.")} />
      <RevealGroup className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {stays.map((s) => (
          <RevealItem key={s.id}><StayCard listing={s} /></RevealItem>
        ))}
      </RevealGroup>
    </section>
  );
}

/** Food, shop and experience Partners. Shows nothing until there is one. */
export function LocalSection({ listings }: { listings: Listing[] }) {
  const t = getT();
  if (listings.length === 0) return null;
  return (
    <section id="local" className="container-page scroll-mt-20 pb-20 md:pb-28">
      <SectionHeading eyebrow={t("Local businesses")} title={t("Food, trips and shops nearby")} body={t("Run by people who live here. Message them directly to order, book or ask.")} />
      <RevealGroup className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {listings.map((l) => (
          <RevealItem key={l.id}><StayCard listing={l} /></RevealItem>
        ))}
      </RevealGroup>
    </section>
  );
}

export function ListYourBusiness() {
  const t = getT();
  return (
    <section className="container-page pb-20 md:pb-28">
      <div className="flex flex-col gap-5 rounded-card border border-border bg-surface p-8 md:flex-row md:items-center md:justify-between md:p-10">
        <div>
          <h2 className="text-2xl font-semibold">{t("Run a business in Tarkarli or Malvan?")}</h2>
          <p className="mt-2 text-muted">{t("List your stay, kitchen, boat trips or shop. A basic listing is free.")}</p>
        </div>
        <Link href="/partners" className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-pill bg-primary px-6 font-semibold text-primary-foreground transition hover:bg-primary/90">{t("List your business")}</Link>
      </div>
    </section>
  );
}

export function FoodTeaser() {
  const t = getT();
  return (
    <section className="container-page pb-20 md:pb-28">
      <Reveal>
        <div className="rounded-card border border-border bg-surface-muted p-8 md:p-12">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-accent">{t("Food")}</p>
          <h2 className="max-w-2xl text-balance text-3xl font-semibold md:text-4xl">{t("Malvani food, cooked to order")}</h2>
          <p className="mt-4 max-w-2xl text-muted">{t("Fresh fish, modak, ghavne, shirwale and solkadhi. Read what to order and how to plan meals around your stay.")}</p>
          <Link href="/food" className="mt-6 inline-flex min-h-11 items-center rounded-pill bg-primary px-6 font-semibold text-primary-foreground transition hover:bg-primary/90">{t("Explore local food")}</Link>
        </div>
      </Reveal>
    </section>
  );
}

/** The guides are in English, so their names stay as they are in every language. */
export function GuidesSection() {
  const t = getT();
  return (
    <section id="guides" className="container-page scroll-mt-20 pb-20 md:pb-28">
      <SectionHeading eyebrow={t("Plan your trip")} title={t("Travel guides")} body={t("How to get here, when to come and what to do.")} />
      <ul lang="en-IN" className="grid gap-4 sm:grid-cols-2">
        {guides.map((g) => (
          <li key={g.slug}><Link href={guidePath(g)} className="flex min-h-14 items-center justify-between gap-3 rounded-card border border-border bg-surface px-5 py-4 font-semibold shadow-card transition hover:bg-surface-muted">{g.title}<span aria-hidden>→</span></Link></li>
        ))}
      </ul>
    </section>
  );
}

export const WHY = [
  { title: "Local hosts", body: "Every stay is run by the family or team who live here, not by an agency." },
  { title: "Book direct", body: "Rooms, rates and payment are arranged with the host, not through an agency." },
  { title: "Ask first", body: "Not sure which place fits? Message any host on WhatsApp before you decide." },
];

export function WhyDirect() {
  const t = getT();
  return (
    <section id="why" className="container-page scroll-mt-20 pb-20 md:pb-28">
      <SectionHeading eyebrow={t("Why Discover Tarkarli")} title={t("Small places, real people")} />
      <RevealGroup className="grid gap-6 md:grid-cols-3">
        {WHY.map((w) => (
          <RevealItem key={w.title} className="border-l-2 border-gold pl-4">
            <h3 className="text-lg font-semibold">{t(w.title)}</h3>
            <p className="mt-1 text-sm text-muted">{t(w.body)}</p>
          </RevealItem>
        ))}
      </RevealGroup>
    </section>
  );
}
