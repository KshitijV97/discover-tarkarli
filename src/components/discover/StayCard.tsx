import Link from "next/link";
import { img } from "@/lib/images";
import { trackedLink } from "@/lib/enquiry";
import { acLabel, enquiryText, listingPath, priceFromLabel, roomsLabel, telLink, whatsappLink, type Listing } from "@/lib/listings";

/** Photo of the stay, or a warm placeholder when the Partner has no photos yet. */
export function StayImage({ listing, w = 900, className = "" }: { listing: Listing; w?: number; className?: string }) {
  const src = listing.photos[0];
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={img(src, w)} alt={`${listing.title}, ${listing.area}`} loading="lazy" className={`h-full w-full object-cover ${className}`} />;
  }
  return (
    <div className={`flex h-full w-full flex-col items-center justify-center gap-1 bg-gradient-to-br from-gold/40 via-accent/25 to-primary/30 p-6 text-center ${className}`}>
      <span className="font-heading text-2xl font-semibold text-foreground">{listing.title}</span>
      <span className="text-xs font-medium uppercase tracking-[0.18em] text-muted">Photos coming soon</span>
    </div>
  );
}

export function StayCard({ listing }: { listing: Listing }) {
  const facts = [roomsLabel(listing.roomCount), acLabel(listing.ac)].filter(Boolean) as string[];
  // Only offer WhatsApp when a number exists; the tap goes through our tracked link (plan 13).
  const hasWa = whatsappLink(listing.phoneWhatsapp, enquiryText(listing.title, listing.partnerType)) !== null;
  const wa = hasWa ? trackedLink("whatsapp", listing.partnerSlug, "card") : null;
  const tel = telLink(listing.phoneCall);
  const btn = "inline-flex min-h-11 flex-1 items-center justify-center rounded-pill px-4 text-sm font-semibold transition";
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-card border border-border bg-surface shadow-card">
      <Link href={listingPath(listing)} className="block aspect-[4/3] overflow-hidden" aria-label={`${listing.title}: details`}>
        <StayImage listing={listing} className="transition duration-700 hover:scale-105" />
      </Link>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-xl font-semibold"><Link href={listingPath(listing)}>{listing.title}</Link></h3>
        <p className="mt-1 text-sm font-medium text-accent">{listing.tagline}</p>
        {facts.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2 text-xs font-semibold" aria-label="Facts">
            {facts.map((f) => <li key={f} className="rounded-pill bg-primary-soft px-3 py-1 text-primary">{f}</li>)}
          </ul>
        )}
        <p className="mt-3 text-sm text-muted">{listing.summary}</p>
        <p className="mt-auto pt-4 text-sm font-semibold">{priceFromLabel(listing.priceFrom, listing.partnerType)}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {listing.bookPath ? (
            <Link href={listing.bookPath} className={`${btn} bg-accent text-accent-foreground hover:bg-accent/90`}>Book online</Link>
          ) : wa ? (
            <a href={wa} rel="nofollow" className={`${btn} bg-accent text-accent-foreground hover:bg-accent/90`}>WhatsApp</a>
          ) : null}
          {listing.bookPath && wa && <a href={wa} rel="nofollow" className={`${btn} border border-border hover:bg-surface-muted`}>WhatsApp</a>}
          {tel && !listing.bookPath && <a href={tel} className={`${btn} border border-border hover:bg-surface-muted`}>Call</a>}
          <Link href={listingPath(listing)} className={`${btn} border border-border hover:bg-surface-muted`}>Details</Link>
        </div>
      </div>
    </article>
  );
}
