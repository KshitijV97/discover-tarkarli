import { describe, expect, it } from "vitest";
import { setupTestDb } from "@/test/integration/harness";
import { listPublishedListings, getPublishedStayBySlug } from "./platform-listings-repo";
import { isPartnerActive, listPartners, PartnerError, setPartnerStatus } from "./platform-partners-repo";

const t = setupTestDb();
const DADA = "dada-vengurlekars-beach-house";

describe("partner on/off switch", () => {
  it("[sanity] TC-PAR-01 hiding a Partner removes it everywhere public, and listing it again restores it", async () => {
    expect(await setPartnerStatus(DADA, "suspended", "owner@example.com")).toBe(true);
    expect((await listPublishedListings("stay")).map((s) => s.partnerSlug)).not.toContain(DADA);
    expect(await getPublishedStayBySlug(DADA)).toBeNull();
    expect(await isPartnerActive(DADA)).toBe(false);
    expect(await setPartnerStatus(DADA, "active", "owner@example.com")).toBe(true);
    expect((await listPublishedListings("stay")).map((s) => s.partnerSlug)).toContain(DADA);
  });

  it("[sanity] TC-PAR-02 a change writes one audit row, and repeating it changes nothing", async () => {
    await setPartnerStatus(DADA, "suspended", "owner@example.com");
    expect(await setPartnerStatus(DADA, "suspended", "owner@example.com")).toBe(false);
    const rows = await t.sql`select actor_email, detail from admin_audit_log where action = 'partner.status' and entity_id = ${DADA}`;
    expect(rows).toHaveLength(1);
    expect(rows[0].detail).toEqual({ from: "active", to: "suspended" });
  });

  it("[sanity] TC-PAR-03 an unknown slug is rejected, and every Partner is listed for the console", async () => {
    await expect(setPartnerStatus("nope", "active", "owner@example.com")).rejects.toBeInstanceOf(PartnerError);
    expect((await listPartners()).map((p) => p.slug)).toEqual(["golden-tide-retreat", DADA, "hotel-vedansh"]);
  });
});
