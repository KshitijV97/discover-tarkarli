import "server-only";
import { changedFields } from "@/lib/admin/diff";
import type { AcKind, PartnerType } from "@/lib/listings";
import { rupeesToPaise } from "@/lib/money";
import { checkListing, listingToForm, type ApplicationForm, type FieldErrors, type ListingContent } from "@/lib/partner-application";
import { writeAudit } from "./audit-repo";
import { db } from "./db";

/** A Partner edits its own live listing (ADR 033). Callers check that the person owns the Partner. */

export class ListingEditError extends Error {
  constructor(message: string, public fields?: FieldErrors) { super(message); }
}

export interface EditableListing {
  partnerId: string; partnerSlug: string; partnerType: PartnerType; title: string; form: ApplicationForm;
  /** Public right now: published, and the Partner is not hidden. */
  live: boolean;
  /** When it last changed, at full precision. A save must name the version it started from. */
  version: string;
}

interface Row {
  area: string; maps_url: string | null; phone_whatsapp: string | null; phone_call: string | null; tagline: string; summary: string; body: string;
  highlights: string[]; room_count: number | null; ac: AcKind | null; price_from: string | null;
}
const toContent = (r: Row): ListingContent => ({
  area: r.area, mapsUrl: r.maps_url, phoneWhatsapp: r.phone_whatsapp, phoneCall: r.phone_call, tagline: r.tagline, summary: r.summary, body: r.body,
  highlights: r.highlights, roomCount: r.room_count, ac: r.ac, priceFrom: r.price_from == null ? null : rupeesToPaise(r.price_from),
});

export async function getEditableListing(slug: string): Promise<EditableListing | null> {
  const [r] = await db()<(Row & { partner_id: string; partner_type: PartnerType; title: string; live: boolean; version: string })[]>`
    select l.*, l.updated_at::text as version, (l.status = 'published' and p.status = 'active') as live
    from listings l join partners p on p.id = l.partner_id
    where p.slug = ${slug} order by l.sort_order, l.title limit 1`;
  if (!r) return null;
  return { partnerId: r.partner_id, partnerSlug: slug, partnerType: r.partner_type, title: r.title, form: listingToForm(toContent(r)), live: r.live, version: r.version };
}

/** Check and save. Refused if the listing changed after `version`, so two people never overwrite each other unseen. */
export async function saveListing(partnerId: string, version: string, form: ApplicationForm, actorEmail: string): Promise<void> {
  await db().begin(async (tx) => {
    const [r] = await tx<(Row & { id: string; partner_type: PartnerType; version: string })[]>`
      select *, updated_at::text as version from listings where partner_id = ${partnerId} order by sort_order, title limit 1 for update`;
    if (!r || r.version !== version) throw new ListingEditError("This listing changed since you opened it. Copy anything you need, then reload the page.");
    const checked = checkListing(form, r.partner_type);
    if (!checked.ok) throw new ListingEditError("Nothing is saved yet. Please fix the marked fields.", checked.errors);
    const d = checked.details;
    const [after] = await tx<Row[]>`
      update listings set area = ${d.area}, maps_url = ${d.mapsUrl ?? null}, phone_whatsapp = ${d.phoneWhatsapp}, phone_call = ${d.phoneCall ?? null},
        tagline = ${d.tagline}, summary = ${d.summary}, body = ${d.body}, highlights = ${d.highlights}, room_count = ${d.roomCount ?? null},
        ac = ${d.ac ?? null}, price_from = ${d.priceFrom ?? null}, updated_at = clock_timestamp()
      where id = ${r.id} returning *`;
    const changes = changedFields({ ...toContent(r) }, { ...toContent(after) });
    if (changes.length) await writeAudit({ partnerId, actorEmail, action: "listing.edit", entity: "listing", entityId: r.id, detail: { changes } }, tx);
  });
}
