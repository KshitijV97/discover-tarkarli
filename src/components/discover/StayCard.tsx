import { getT } from "@/lib/server/i18n";
import Link from "next/link";
import { img } from "@/lib/images";
import { trackedLink } from "@/lib/enquiry";
import { WhatsAppLink } from "@/components/ui/WhatsAppLink";
import { acLabel, enquiryText, listingPath, priceFromLabel, roomsLabel, telLink, whatsappLink, type Listing } from "@/lib/listings";

/** Photo of the stay, or a warm placeholder when the Partner has no photos yet. */
export function StayImage({ listing, w = 900, className = "" }: { listing: Listing; w?: number; className?: string }) {
  const t = getT();
  const src = listing.photos[0];
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={img(src, w)} alt={`${listing.title}, ${listing.area}`} loading="lazy" className={`h-full w-full object-cover ${className}`} />;
  }
  return (
    <div className={`flex h-full w-full flex-col items-center justify-center gap-1 bg-gradient-to-br from-gold/40 via-accent/25 to-primary/30 p-6 text-center ${className}`}>
      <span className="font-heading text-2xl font-semibold text-foreground">{listing.title}</span>
      <span className="text-xs font-medium uppercase tracking-[0.18em] text-muted">{t("Photos coming soon")}</span>
    </div>
  );
}

export function StayCard({ listing }: { listing: Listing }) {
  const t = getT();
  const facts = [roomsLabel(listing.roomCount), acLabel(listing.ac)].filter(Boolean) as string[];
  // Only offer a button when its number exists; the taps go through our tracked links (plan 13).
  const hasWa = whatsappLink(listing.phoneWhatsapp, enquiryText(listing.title, listing.partnerType)) !== null;
  const wa = hasWa ? trackedLink("whatsapp", listing.partnerSlug, "card") : null;
  const call = telLink(listing.phoneCall) ? trackedLink("call", listing.partnerSlug, "card") : null;
  const btn = "inline-flex items-center justify-center whitespace-nowrap rounded-pill px-4 font-semibold transition";
  const pairs = listing.bookPath ? !!wa : !!call; // is there a button to sit beside Details?
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-card border border-border bg-surface shadow-card">
      <Link href={listingPath(listing)} className="block aspect-[4/3] overflow-hidden" aria-label={`${listing.title}: details`}>
        <StayImage listing={listing} className="transition duration-700 hover:scale-105" />
      </Link>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-xl font-semibold"><Link href={listingPath(listing)}>{listing.title}</Link></h3>
        <p className="mt-1 text-sm font-medium text-accent">{t(listing.tagline)}</p>
        {facts.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2 text-xs font-semibold" aria-label={t("Facts")}>
            {facts.map((f) => <li key={f} className="rounded-pill bg-primary-soft px-3 py-1 text-primary">{t(f)}</li>)}
          </ul>
        )}
        <p className="mt-3 text-sm text-muted">{t(listing.summary)}</p>
        <p className="mt-auto pt-4 text-sm font-semibold">{t(priceFromLabel(listing.priceFrom, listing.partnerType))}</p>
        {/* The main action has a row to itself, so its label never wraps; the rest share the next one. */}
        <div className="mt-3 grid grid-cols-2 gap-3">
          {listing.bookPath && <Link href={listing.bookPath} className={`${btn} col-span-2 min-h-12 bg-accent text-base text-accent-foreground hover:bg-accent/90`}>{t("Book online")}</Link>}
          {wa && <WhatsAppLink href={wa} className={`${btn} ${listing.bookPath ? "min-h-11 text-sm" : "col-span-2 min-h-12 text-base"}`} />}
          {call && !listing.bookPath && <a href={call} rel="nofollow" className={`${btn} min-h-11 border border-border text-sm hover:bg-surface-muted`}>{t("Call")}</a>}
          <Link href={listingPath(listing)} className={`${btn} min-h-11 border border-border text-sm hover:bg-surface-muted ${pairs ? "" : "col-span-2"}`}>{t("Details")}</Link>
        </div>
      </div>
    </article>
  );
}
