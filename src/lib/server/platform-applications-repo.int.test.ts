import { afterEach, describe, expect, it } from "vitest";
import { setupTestDb } from "@/test/integration/harness";
import type { ApplicationForm } from "@/lib/partner-application";
import { decideApplication, getMyApplication, listPendingApplications, MAX_PER_USER, saveApplication } from "./platform-applications-repo";
import { getPublishedListingBySlug, listPublishedListings } from "./platform-listings-repo";
import { loadAccess } from "./platform-staff-auth";

const t = setupTestDb();
const ADMIN = "boss@dt.test";
const form: ApplicationForm = {
  businessName: "Sai Boat Trips", partnerType: "experience", contactName: "Sai", area: "Devbag", phoneWhatsapp: "9876543210",
  tagline: "Backwater and dolphin trips", summary: "Two-hour backwater trips from Devbag jetty with a local crew.", highlights: "Life jackets", priceFrom: "499.50",
};
const user = async (email = "sai@dt.test") => (await t.sql`insert into users (email) values (${email}) returning id`)[0].id as string;
const pending = async () => { const [a] = await listPendingApplications(); return [a.id, a.submittedAt.toISOString()] as const; };

// Partners come from a migration, so the harness does not clear them; drop the ones these tests approve.
afterEach(async () => {
  await t.sql`truncate partner_applications, partner_memberships, admin_audit_log`;
  await t.sql`delete from partners where slug like 'sai-boat-trips%'`;
});

describe("Partner applications", () => {
  it("[sanity] TC-ONB-10 approval publishes the listing and makes the applicant its owner", async () => {
    const id = await user();
    await saveApplication(id, form, true);
    const r = await decideApplication(...(await pending()), { kind: "approve" }, ADMIN);
    expect(r).toEqual({ applicantEmail: "sai@dt.test", businessName: "Sai Boat Trips", path: "/local/sai-boat-trips" });
    const l = await getPublishedListingBySlug("sai-boat-trips");
    expect(l).toMatchObject({ partnerType: "experience", phoneWhatsapp: "+919876543210", priceFrom: 49950, highlights: ["Life jackets"], bookPath: null });
    expect((await listPublishedListings("stay")).some((x) => x.partnerSlug === "sai-boat-trips")).toBe(false);
    expect((await loadAccess(id))?.memberships).toEqual([{ partnerId: l!.partnerId, role: "owner" }]);
    expect((await getMyApplication(id))?.status).toBe("approved");
    expect(await t.sql`select 1 from admin_audit_log where action = 'partner.approve' and actor_email = ${ADMIN}`).toHaveLength(1);
  });

  it("[sanity] TC-ONB-11 a submit with mistakes keeps what was typed as a draft and stays out of the queue", async () => {
    const id = await user();
    await expect(saveApplication(id, { ...form, phoneWhatsapp: "1" }, true)).rejects.toMatchObject({ fields: { phoneWhatsapp: expect.any(String) } });
    expect(await getMyApplication(id)).toMatchObject({ status: "draft", form: { phoneWhatsapp: "1" } });
    expect(await listPendingApplications()).toEqual([]);
  });

  it("[sanity] TC-ONB-12 a sent application is locked until changes are asked for, then can be sent again", async () => {
    const id = await user();
    await saveApplication(id, form, true, new Date("2026-12-22T10:00:00Z"));
    await expect(saveApplication(id, { ...form, tagline: "Sneaky edit" }, false)).rejects.toThrow(/already with us/);
    const first = await pending();
    await decideApplication(...first, { kind: "changes", note: "Add a price" }, ADMIN);
    expect(await getMyApplication(id)).toMatchObject({ status: "changes_requested", reviewNote: "Add a price" });
    await saveApplication(id, { ...form, tagline: "Now with sunset trips" }, true, new Date("2026-12-22T11:00:00Z"));
    // The admin's old page must not approve a version nobody has read.
    await expect(decideApplication(...first, { kind: "approve" }, ADMIN)).rejects.toThrow(/changed since/);
    await decideApplication(...(await pending()), { kind: "approve" }, ADMIN);
    expect((await getPublishedListingBySlug("sai-boat-trips"))?.tagline).toBe("Now with sunset trips");
  });

  it("TC-ONB-13 two approvals at once make one Partner, and a second business of that name gets its own slug", async () => {
    await saveApplication(await user(), form, true);
    const p = await pending();
    const both = await Promise.allSettled([decideApplication(...p, { kind: "approve" }, ADMIN), decideApplication(...p, { kind: "approve" }, ADMIN)]);
    expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    await saveApplication(await user("two@dt.test"), form, true);
    expect((await decideApplication(...(await pending()), { kind: "approve" }, ADMIN)).path).toBe("/local/sai-boat-trips-2");
  });

  it("TC-ONB-14 declining creates nothing, and one account can only try so many times", async () => {
    const id = await user();
    for (let i = 0; i < MAX_PER_USER; i++) {
      await saveApplication(id, form, true);
      await decideApplication(...(await pending()), { kind: "decline", note: "No" }, ADMIN);
    }
    expect(await getPublishedListingBySlug("sai-boat-trips")).toBeNull();
    await expect(saveApplication(id, form, false)).rejects.toThrow(/limit/);
  });
});
