import { NextResponse, type NextRequest } from "next/server";
import { isUncountedAgent } from "@/lib/enquiry";
import { allowView, clientIp, recordListingView } from "@/lib/server/enquiry-repo";
import { getPublishedListingBySlug } from "@/lib/server/platform-listings-repo";

export const dynamic = "force-dynamic";

/** Counts one view of a listing page (plan 13 in docs/roadmap.md). Sent by `ViewBeacon`; best effort, like taps. */
export async function POST(req: NextRequest, { params }: { params: { slug: string } }) {
  const listing = await getPublishedListingBySlug(params.slug);
  if (!listing) return new NextResponse(null, { status: 404 });

  const userAgent = req.headers.get("user-agent");
  const ip = clientIp(req);
  // Browsers say where a request came from. Old ones say nothing, and those still count.
  const elsewhere = !["same-origin", null].includes(req.headers.get("sec-fetch-site"));
  if (!elsewhere && !isUncountedAgent(userAgent) && allowView(ip)) {
    await recordListingView({ partnerId: listing.partnerId, listingId: listing.id, ip, userAgent: userAgent! });
  }
  return new NextResponse(null, { status: 204 });
}
