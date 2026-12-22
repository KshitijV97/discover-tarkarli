import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { listingPath } from "@/lib/listings";
import { getListingPhotos } from "@/lib/server/platform-listing-photos";
import { requirePartnerOwner } from "@/lib/server/session";
import { storage } from "@/lib/storage";
import { PhotoManager } from "./PhotoManager";

export const metadata: Metadata = { title: "Listing photos", robots: { index: false } };
export const dynamic = "force-dynamic";

/** A Partner owner (or a platform admin) adds, orders and removes the photos on the public listing. */
export default async function ListingPhotosPage({ params }: { params: { slug: string } }) {
  const listing = await getListingPhotos(params.slug);
  await requirePartnerOwner(listing?.partnerId ?? null, `/console/${encodeURIComponent(params.slug)}/photos`);
  if (!listing) notFound();
  return (
    <div className="container-page max-w-2xl pb-10 pt-24">
      <Link href="/console" className="inline-flex min-h-11 items-center text-sm text-muted hover:underline">← Console</Link>
      <h1 className="mt-2 text-3xl font-semibold">Photos of {listing.title}</h1>
      <p className="mt-2 text-sm text-muted">
        {listing.live ? "Changes show on your public page at once." : "Your listing is hidden right now. Photos will show once it is listed again."}
        {" "}Only add photos you took or may use. We remove the location that phones save inside a photo.
      </p>
      {listing.live && <Link href={listingPath(listing)} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline">See your public page</Link>}
      <PhotoManager slug={listing.partnerSlug} title={listing.title} initial={listing.photos} canUpload={storage() !== null} />
    </div>
  );
}
