import "server-only";
import { writeAudit } from "./audit-repo";
import { db } from "./db";
import { checkApplication, freeSlug, slugify, type ApplicationForm, type ApplicationStatus, type FieldErrors } from "@/lib/partner-application";
import { listingPath, type PartnerType } from "@/lib/listings";

/** Partner applications (ADR 030). The applicant edits their own; platform admins decide (callers check who is asking). */

export class ApplicationError extends Error {
  constructor(message: string, public fields?: FieldErrors) { super(message); }
}

/** Applications one account may ever start; stops a declined account from filling the queue. */
export const MAX_PER_USER = 5;

export interface Application {
  id: string; status: ApplicationStatus; form: ApplicationForm; reviewNote: string | null; submittedAt: Date | null;
}
type Row = { id: string; status: ApplicationStatus; details: ApplicationForm; review_note: string | null; submitted_at: Date | null };
const toApp = (r: Row): Application => ({ id: r.id, status: r.status, form: r.details, reviewNote: r.review_note, submittedAt: r.submitted_at });

/** The person's newest application, or null. */
export async function getMyApplication(userId: string): Promise<Application | null> {
  const [r] = await db()<Row[]>`
    select id, status, details, review_note, submitted_at from partner_applications
    where user_id = ${userId} order by created_at desc limit 1`;
  return r ? toApp(r) : null;
}

/** Save the form; with `submit`, check it in full and put it in the review queue. */
export async function saveApplication(userId: string, form: ApplicationForm, submit: boolean, now = new Date()): Promise<void> {
  const checked = submit ? checkApplication(form) : null;
  await db().begin(async (tx) => {
    const [user] = await tx`select id from users where id = ${userId} for update`; // one save at a time per person
    if (!user) throw new ApplicationError("Please sign in again.");
    const rows = await tx<{ id: string; status: ApplicationStatus }[]>`
      select id, status from partner_applications where user_id = ${userId} order by created_at desc`;
    const open = rows.find((r) => r.status === "draft" || r.status === "changes_requested" || r.status === "submitted");
    if (open?.status === "submitted") throw new ApplicationError("Your application is already with us, so it can't be changed right now.");
    if (open) await tx`update partner_applications set details = ${tx.json(form as never)} where id = ${open.id}`;
    else {
      if (rows.length >= MAX_PER_USER) throw new ApplicationError("This account has reached its limit of applications. Please contact us.");
      await tx`insert into partner_applications (user_id, details) values (${userId}, ${tx.json(form as never)})`;
    }
    if (checked?.ok) {
      await tx`update partner_applications set status = 'submitted', submitted_at = ${now}, review_note = null
               where user_id = ${userId} and status in ('draft', 'changes_requested')`;
    }
  });
  // Thrown after the save on purpose: what was typed is kept while the mistakes are fixed.
  if (checked && !checked.ok) throw new ApplicationError("Please fix the marked fields.", checked.errors);
}

export interface PendingApplication extends Application { applicantEmail: string | null; submittedAt: Date }

export async function listPendingApplications(): Promise<PendingApplication[]> {
  const rows = await db()<(Row & { email: string | null })[]>`
    select a.id, a.status, a.details, a.review_note, a.submitted_at, u.email
    from partner_applications a join users u on u.id = a.user_id
    where a.status = 'submitted' order by a.submitted_at`;
  return rows.map((r) => ({ ...toApp(r), submittedAt: r.submitted_at!, applicantEmail: r.email }));
}

export async function countPendingApplications(): Promise<number> {
  const [r] = await db()<{ n: number }[]>`select count(*)::int as n from partner_applications where status = 'submitted'`;
  return r.n;
}

/** Who hears about a new application. */
export async function platformAdminEmails(): Promise<string[]> {
  const rows = await db()<{ email: string }[]>`select email from users where (is_platform_admin or role = 'admin') and email is not null`;
  return rows.map((r) => r.email);
}

export type Decision = { kind: "approve" } | { kind: "changes" | "decline"; note: string };
export interface DecisionResult { applicantEmail: string | null; businessName: string; path: string | null }

/**
 * Decide on a submitted application. `submittedAt` is the version the admin was looking at: if the applicant
 * has resubmitted since, nothing happens. Approval creates the Partner, its published listing and the
 * applicant's owner membership in one transaction.
 */
export async function decideApplication(id: string, submittedAt: string, d: Decision, actorEmail: string, now = new Date()): Promise<DecisionResult> {
  return db().begin(async (tx) => {
    const [a] = await tx<(Row & { user_id: string; email: string | null })[]>`
      select a.id, a.status, a.details, a.review_note, a.submitted_at, a.user_id, u.email
      from partner_applications a join users u on u.id = a.user_id where a.id = ${id} for update of a`;
    if (!a || a.status !== "submitted" || a.submitted_at?.toISOString() !== submittedAt) {
      throw new ApplicationError("This application changed since you opened it. Reload the page and look again.");
    }
    const businessName = a.details.businessName ?? "your business";
    if (d.kind !== "approve") {
      await tx`update partner_applications set status = ${d.kind === "changes" ? "changes_requested" : "declined"},
                 review_note = ${d.note}, reviewed_at = ${now}, reviewed_by = ${actorEmail} where id = ${id}`;
      return { applicantEmail: a.email, businessName, path: null };
    }
    const checked = checkApplication(a.details);
    if (!checked.ok) throw new ApplicationError("Some details no longer pass our checks. Ask for changes instead.");
    const f = checked.details;
    await tx`select pg_advisory_xact_lock(hashtext('partner-slug'))`; // two approvals must not pick the same slug
    const taken = await tx<{ slug: string }[]>`select slug from partners where slug like ${slugify(f.businessName) + "%"}`;
    const slug = freeSlug(f.businessName, taken.map((t) => t.slug));
    const [p] = await tx<{ id: string }[]>`
      insert into partners (slug, name, partner_type, status) values (${slug}, ${f.businessName}, ${f.partnerType}, 'active') returning id`;
    await tx`
      insert into listings (partner_id, partner_type, title, tagline, summary, body, area, address, maps_url,
                            phone_whatsapp, phone_call, highlights, room_count, ac, price_from, status, sort_order)
      values (${p.id}, ${f.partnerType}, ${f.businessName}, ${f.tagline}, ${f.summary}, ${f.body}, ${f.area}, ${f.address}, ${f.mapsUrl ?? null},
              ${f.phoneWhatsapp}, ${f.phoneCall ?? null}, ${f.highlights}, ${f.roomCount ?? null}, ${f.ac ?? null}, ${f.priceFrom ?? null}, 'published', 100)`;
    await tx`insert into partner_memberships (partner_id, user_id, role) values (${p.id}, ${a.user_id}, 'owner')`;
    await tx`update partner_applications set status = 'approved', partner_id = ${p.id}, review_note = null,
               reviewed_at = ${now}, reviewed_by = ${actorEmail} where id = ${id}`;
    await writeAudit({ partnerId: p.id, actorEmail, action: "partner.approve", entity: "partner", entityId: slug, detail: { application: id } }, tx);
    return { applicantEmail: a.email, businessName, path: listingPath({ partnerSlug: slug, partnerType: f.partnerType as PartnerType }) };
  });
}
