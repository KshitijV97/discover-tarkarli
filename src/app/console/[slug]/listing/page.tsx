import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { listingPath } from "@/lib/listings";
import { getEditableListing } from "@/lib/server/platform-listing-editor";
import { requirePartnerOwner } from "@/lib/server/session";
import { EditListingForm } from "./EditListingForm";

export const metadata: Metadata = { title: "Edit listing", robots: { index: false } };
export const dynamic = "force-dynamic";

/** A Partner owner (or a platform admin) edits the Partner's public listing. */
export default async function EditListingPage({ params }: { params: { slug: string } }) {
  const listing = await getEditableListing(params.slug);
  await requirePartnerOwner(listing?.partnerId ?? null, `/console/${encodeURIComponent(params.slug)}/listing`);
  if (!listing) notFound();
  const path = listingPath(listing);
  return (
    <div className="container-page max-w-2xl pb-10 pt-24">
      <Link href="/console" className="inline-flex min-h-11 items-center text-sm text-muted hover:underline">← Console</Link>
      <h1 className="mt-2 text-3xl font-semibold">{listing.title}</h1>
      <p className="mt-2 text-sm text-muted">
        {listing.live ? "Changes show on your public page as soon as you save." : "Your listing is hidden right now. Changes are saved and will show once it is listed again."}
        {" "}To change the name or the kind of business, ask us.
      </p>
      <EditListingForm slug={listing.partnerSlug} version={listing.version} initial={listing.form} stay={listing.partnerType === "stay"} publicPath={listing.live ? path : null} />
    </div>
  );
}
