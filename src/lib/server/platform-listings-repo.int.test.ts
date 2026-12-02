import { describe, expect, it } from "vitest";
import { setupTestDb } from "@/test/integration/harness";
import { getPublishedStayBySlug, listPublishedListings } from "./platform-listings-repo";

const t = setupTestDb();

describe("listings repo", () => {
  it("[sanity] TC-LST-04 lists the three seeded stays, Golden Tide first", async () => {
    const stays = await listPublishedListings("stay");
    expect(stays.map((s) => s.partnerSlug)).toEqual(["golden-tide-retreat", "dada-vengurlekars-beach-house", "hotel-vedansh"]);
    const dada = stays[1];
    expect(dada).toMatchObject({ roomCount: 4, ac: "non_ac", bookPath: null, priceFrom: null });
    expect(dada.phoneWhatsapp).toBe("+917620342785");
  });

  it("[sanity] TC-LST-02 drafts and suspended Partners never appear publicly", async () => {
    await t.sql`update listings set status = 'draft' where title = 'Hotel Vedansh'`;
    await t.sql`update partners set status = 'suspended' where slug = 'dada-vengurlekars-beach-house'`;
    expect((await listPublishedListings("stay")).map((s) => s.partnerSlug)).toEqual(["golden-tide-retreat"]);
    expect(await getPublishedStayBySlug("hotel-vedansh")).toBeNull();
    expect(await getPublishedStayBySlug("dada-vengurlekars-beach-house")).toBeNull();
    expect(await getPublishedStayBySlug("nope")).toBeNull();
    await t.sql`update listings set status = 'published' where title = 'Hotel Vedansh'`;
    await t.sql`update partners set status = 'active' where slug = 'dada-vengurlekars-beach-house'`;
  });

  it("[sanity] TC-LST-16 a stay page resolves by Partner slug", async () => {
    const l = await getPublishedStayBySlug("golden-tide-retreat");
    expect(l).toMatchObject({ title: "Golden Tide Retreat", roomCount: 6, bookPath: "/book" });
  });
});
