import Link from "next/link";
import { img, srcSet } from "@/lib/images";
import { trackedLink } from "@/lib/enquiry";
import { acLabel, enquiryText, priceFromLabel, roomsLabel, telLink, TYPE_LABEL, whatsappLink, type Listing } from "@/lib/listings";
import { StayImage } from "./StayCard";

/** A Partner's public listing page, for every kind of Partner. */
export function ListingPage({ listing: l }: { listing: Listing }) {
  const stay = l.partnerType === "stay";
  const wa = whatsappLink(l.phoneWhatsapp, enquiryText(l.title, l.partnerType)) ? trackedLink("whatsapp", l.partnerSlug, "detail") : null;
  const tel = telLink(l.phoneCall);
  const facts = [stay ? null : TYPE_LABEL[l.partnerType], roomsLabel(l.roomCount), acLabel(l.ac), l.area].filter(Boolean) as string[];
  const btn = "inline-flex min-h-12 items-center justify-center rounded-pill px-6 font-semibold transition";
  return (
    <article className="pb-20">
      <div className="h-[45svh] min-h-72 w-full overflow-hidden"><StayImage listing={l} w={1800} /></div>
      <div className="container-page max-w-3xl pt-8">
        <Link href={stay ? "/#stays" : "/#local"} className="text-sm text-muted hover:underline">← {stay ? "All stays" : "Food, trips and shops"}</Link>
        <h1 className="mt-3 text-balance text-4xl font-semibold md:text-5xl">{l.title}</h1>
        <p className="mt-2 text-lg font-medium text-accent">{l.tagline}</p>
        <ul className="mt-4 flex flex-wrap gap-2 text-xs font-semibold" aria-label="Facts">
          {facts.map((f) => <li key={f} className="rounded-pill bg-primary-soft px-3 py-1 text-primary">{f}</li>)}
        </ul>
        <p className="mt-6 text-lg text-muted">{l.summary}</p>
        {l.body.split(/\n{2,}/).map((p, i) => <p key={i} className="mt-4">{p}</p>)}
        {l.highlights.length > 0 && (
          <ul className="mt-6 grid gap-2 sm:grid-cols-2">
            {l.highlights.map((h) => <li key={h} className="rounded-md border border-border bg-surface px-4 py-3 text-sm font-medium">{h}</li>)}
          </ul>
        )}
        {l.photos.length > 1 && (
          <ul className="mt-8 grid gap-3 sm:grid-cols-2" aria-label="Photos">
            {l.photos.slice(1).map((p, i) => (
              <li key={p} className="aspect-[4/3] overflow-hidden rounded-card">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img(p, 800)} srcSet={srcSet(p)} sizes="(min-width: 640px) 360px, 100vw" alt={`${l.title}, photo ${i + 2}`} loading="lazy" className="h-full w-full object-cover" />
              </li>
            ))}
          </ul>
        )}
        <p className="mt-8 font-semibold">{priceFromLabel(l.priceFrom, l.partnerType)}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          {l.bookPath && <Link href={l.bookPath} className={`${btn} bg-accent text-accent-foreground hover:bg-accent/90`}>Book online</Link>}
          {wa && <a href={wa} rel="nofollow" className={`${btn} ${l.bookPath ? "border border-border hover:bg-surface-muted" : "bg-accent text-accent-foreground hover:bg-accent/90"}`}>WhatsApp {l.partnerName.split(" ")[0]}</a>}
          {tel && <a href={tel} className={`${btn} border border-border hover:bg-surface-muted`}>Call</a>}
          {l.mapsUrl && <a href={l.mapsUrl} target="_blank" rel="noopener noreferrer" className={`${btn} border border-border hover:bg-surface-muted`}>Open in Maps</a>}
        </div>
        <p className="mt-6 text-sm text-muted">Sold and run by {l.partnerName}. {stay ? "Rooms, rates" : "Orders, bookings"} and payment are arranged directly with them.</p>
      </div>
    </article>
  );
}
