import { NextResponse, type NextRequest } from "next/server";
import { CHANNEL_BY_SEGMENT, isUncountedRequest, parseSource } from "@/lib/enquiry";
import { enquiryText, telLink, whatsappLink } from "@/lib/listings";
import { allowTap, recordEnquiryClick } from "@/lib/server/enquiry-repo";
import { getPublishedListingBySlug } from "@/lib/server/platform-listings-repo";

export const dynamic = "force-dynamic";

type Ctx = { params: { channel: string; slug: string } };

const clientIp = (req: NextRequest) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

/**
 * Tracked WhatsApp / call link (plan 13 in docs/roadmap.md).
 * The destination comes from the Partner's published listing, never from the URL,
 * so this cannot be used as an open redirect. Counting is best-effort and never
 * delays or blocks the redirect.
 */
async function handle(req: NextRequest, { params }: Ctx, method: string) {
  const channel = CHANNEL_BY_SEGMENT[params.channel];
  if (!channel) return new NextResponse("Not found", { status: 404 });
  const listing = await getPublishedListingBySlug(params.slug);
  if (!listing) return new NextResponse("Not found", { status: 404 });

  const target = channel === "whatsapp"
    ? whatsappLink(listing.phoneWhatsapp, enquiryText(listing.title, listing.partnerType))
    : telLink(listing.phoneCall);
  if (!target) return new NextResponse("Not found", { status: 404 });

  const userAgent = req.headers.get("user-agent");
  const ip = clientIp(req);
  if (!isUncountedRequest(method, userAgent) && allowTap(ip)) {
    await recordEnquiryClick({
      partnerId: listing.partnerId, listingId: listing.id, channel,
      src: parseSource(req.nextUrl.searchParams.get("src")), ip, userAgent: userAgent!,
    });
  }
  const res = NextResponse.redirect(target, 302);
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export const GET = (req: NextRequest, ctx: Ctx) => handle(req, ctx, "GET");
export const HEAD = (req: NextRequest, ctx: Ctx) => handle(req, ctx, "HEAD");
