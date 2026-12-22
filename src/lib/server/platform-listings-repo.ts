import "server-only";
import { db } from "./db";
import { rupeesToPaise } from "@/lib/money";
import type { AcKind, Listing, PartnerType } from "@/lib/listings";

interface Row {
  id: string; partner_id: string; partner_slug: string; partner_name: string; partner_type: PartnerType;
  title: string; tagline: string; summary: string; body: string; area: string; maps_url: string | null;
  phone_whatsapp: string | null; phone_call: string | null; photos: string[]; highlights: string[];
  room_count: number | null; ac: AcKind | null; price_from: string | null; book_path: string | null;
}

const toListing = (r: Row): Listing => ({
  id: r.id, partnerId: r.partner_id, partnerSlug: r.partner_slug, partnerName: r.partner_name,
  partnerType: r.partner_type, title: r.title, tagline: r.tagline, summary: r.summary, body: r.body,
  area: r.area, mapsUrl: r.maps_url, phoneWhatsapp: r.phone_whatsapp, phoneCall: r.phone_call,
  photos: r.photos, highlights: r.highlights, roomCount: r.room_count, ac: r.ac,
  priceFrom: r.price_from == null ? null : rupeesToPaise(r.price_from), bookPath: r.book_path,
});

const select = () => db()`
  select l.id, l.partner_id, p.slug as partner_slug, p.name as partner_name, l.partner_type,
         l.title, l.tagline, l.summary, l.body, l.area, l.maps_url, l.phone_whatsapp, l.phone_call,
         l.photos, l.highlights, l.room_count, l.ac, l.price_from, l.book_path
  from listings l join partners p on p.id = l.partner_id
  where l.status = 'published' and p.status = 'active'`;

/** Public means: the listing is published AND its Partner is active. Drafts and suspended Partners never show. */
export async function listPublishedListings(...types: PartnerType[]): Promise<Listing[]> {
  const rows = await db()<Row[]>`${select()} and l.partner_type = any(${types}) order by l.sort_order, l.title`;
  return rows.map(toListing);
}

/** Any kind of Partner's public listing. */
export async function getPublishedListingBySlug(slug: string): Promise<Listing | null> {
  const rows = await db()<Row[]>`${select()} and p.slug = ${slug} limit 1`;
  return rows[0] ? toListing(rows[0]) : null;
}

export async function getPublishedStayBySlug(slug: string): Promise<Listing | null> {
  const l = await getPublishedListingBySlug(slug);
  return l?.partnerType === "stay" ? l : null;
}
