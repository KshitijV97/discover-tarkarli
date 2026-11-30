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

/** Public means: the listing is published AND its Partner is active. Drafts and suspended Partners never show. */
export async function listPublishedListings(type: PartnerType): Promise<Listing[]> {
  const rows = await db()<Row[]>`
    select l.id, l.partner_id, p.slug as partner_slug, p.name as partner_name, l.partner_type,
           l.title, l.tagline, l.summary, l.body, l.area, l.maps_url, l.phone_whatsapp, l.phone_call,
           l.photos, l.highlights, l.room_count, l.ac, l.price_from, l.book_path
    from listings l join partners p on p.id = l.partner_id
    where l.partner_type = ${type} and l.status = 'published' and p.status = 'active'
    order by l.sort_order, l.title`;
  return rows.map(toListing);
}

export async function getPublishedStayBySlug(slug: string): Promise<Listing | null> {
  const rows = await db()<Row[]>`
    select l.id, l.partner_id, p.slug as partner_slug, p.name as partner_name, l.partner_type,
           l.title, l.tagline, l.summary, l.body, l.area, l.maps_url, l.phone_whatsapp, l.phone_call,
           l.photos, l.highlights, l.room_count, l.ac, l.price_from, l.book_path
    from listings l join partners p on p.id = l.partner_id
    where p.slug = ${slug} and l.partner_type = 'stay' and l.status = 'published' and p.status = 'active'
    limit 1`;
  return rows[0] ? toListing(rows[0]) : null;
}
