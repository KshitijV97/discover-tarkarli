import "server-only";
import { db } from "./db";
import { writeAudit } from "./audit-repo";

export type PartnerStatus = "applied" | "active" | "suspended";

export interface PartnerRow {
  id: string;
  slug: string;
  name: string;
  partnerType: string;
  status: PartnerStatus;
  listingStatus: "draft" | "published" | null;
}

export class PartnerError extends Error {}

/** Every Partner with the state of its listing, for the owner's console. */
export async function listPartners(): Promise<PartnerRow[]> {
  const rows = await db()<{ id: string; slug: string; name: string; partner_type: string; status: PartnerStatus; listing_status: "draft" | "published" | null }[]>`
    select p.id, p.slug, p.name, p.partner_type, p.status, l.status as listing_status
    from partners p left join listings l on l.partner_id = p.id
    order by l.sort_order nulls last, p.created_at, p.name`;
  return rows.map((r) => ({ id: r.id, slug: r.slug, name: r.name, partnerType: r.partner_type, status: r.status, listingStatus: r.listing_status }));
}

/** Name and id by slug, listed or not. For the console, which checks access itself. */
export async function getPartnerBySlug(slug: string): Promise<{ id: string; name: string } | null> {
  const rows = await db()<{ id: string; name: string }[]>`select id, name from partners where slug = ${slug}`;
  return rows[0] ?? null;
}

/** Is this Partner publicly listed? Pages that live outside the listing queries use it to honour the switch. */
export async function isPartnerActive(slug: string): Promise<boolean> {
  const rows = await db()<{ status: string }[]>`select status from partners where slug = ${slug}`;
  return rows[0]?.status === "active";
}

/**
 * The owner's switch: `active` lists the Partner everywhere, `suspended` hides it completely
 * (landing page, stay page, and its own page). Nothing is deleted, and bookings already made stay valid.
 * Writes one audit row. Returns whether anything changed.
 */
export async function setPartnerStatus(slug: string, status: "active" | "suspended", actorEmail: string): Promise<boolean> {
  return db().begin(async (tx) => {
    const rows = await tx<{ id: string; status: PartnerStatus }[]>`select id, status from partners where slug = ${slug} for update`;
    const p = rows[0];
    if (!p) throw new PartnerError(`No partner with slug "${slug}"`);
    if (p.status === status) return false;
    await tx`update partners set status = ${status} where id = ${p.id}`;
    await writeAudit({ partnerId: p.id, actorEmail, action: "partner.status", entity: "partner", entityId: slug, detail: { from: p.status, to: status } }, tx);
    return true;
  });
}
