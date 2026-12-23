import { afterEach, describe, expect, it } from "vitest";
import { setupTestDb } from "@/test/integration/harness";
import type { ApplicationForm } from "@/lib/partner-application";
import { getEditableListing, ListingEditError, saveListing } from "./platform-listing-editor";
import { getPublishedListingBySlug } from "./platform-listings-repo";

const t = setupTestDb();
const DADA = "dada-vengurlekars-beach-house";
const OWNER = "dada@dt.test";
const form: ApplicationForm = {
  area: "Tarkarli", phoneWhatsapp: "98765 43210", tagline: "Right on the beach", summary: "Four simple rooms in a tiled family house on the beach.",
  highlights: "On the beach\nFamily run", roomCount: "4", ac: "non_ac", priceFrom: "2500",
};

// Listings come from a migration, so the harness does not reset them.
const original = () => t.sql`select * from listings order by id`;
let before: Awaited<ReturnType<typeof original>> | undefined;
const open = async () => { before ??= await original(); return (await getEditableListing(DADA))!; };
afterEach(async () => {
  for (const { id, ...row } of before ?? []) await t.sql`update listings set ${t.sql(row)} where id = ${id}`;
  await t.sql`truncate admin_audit_log`;
});

describe("listing editor", () => {
  it("TC-LST-21 a saved edit is public at once, touches no other Partner, and is audited", async () => {
    const l = await open();
    await saveListing(l.partnerId, l.version, form, OWNER);
    expect(await getPublishedListingBySlug(DADA)).toMatchObject({
      title: l.title, tagline: "Right on the beach", phoneWhatsapp: "+919876543210", phoneCall: null, priceFrom: 250000, highlights: ["On the beach", "Family run"],
    });
    const others = (await original()).filter((r) => r.partner_id !== l.partnerId);
    expect(others).toEqual(before!.filter((r) => r.partner_id !== l.partnerId));
    const [a] = await t.sql`select partner_id, actor_email, detail from admin_audit_log where action = 'listing.edit'`;
    expect(a).toMatchObject({ partner_id: l.partnerId, actor_email: OWNER });
    expect(a.detail.changes).toContainEqual({ field: "priceFrom", from: null, to: 250000 });
  });

  it("TC-LST-22 a save from an out-of-date screen is refused and changes nothing", async () => {
    const l = await open();
    await saveListing(l.partnerId, l.version, form, OWNER);
    await expect(saveListing(l.partnerId, l.version, { ...form, tagline: "An older edit" }, OWNER)).rejects.toThrow(/changed since/);
    expect((await getPublishedListingBySlug(DADA))!.tagline).toBe("Right on the beach");
    const again = await getEditableListing(DADA);
    await saveListing(l.partnerId, again!.version, { ...form, tagline: "A newer edit" }, OWNER);
    expect((await getPublishedListingBySlug(DADA))!.tagline).toBe("A newer edit");
  });

  it("TC-LST-23 mistakes are named and nothing is saved", async () => {
    const l = await open();
    const err = await saveListing(l.partnerId, l.version, { ...form, phoneWhatsapp: "123" }, OWNER).catch((e) => e);
    expect(err).toBeInstanceOf(ListingEditError);
    expect(Object.keys(err.fields)).toEqual(["phoneWhatsapp"]);
    expect((await getEditableListing(DADA))!.version).toBe(l.version);
  });

  it("TC-LST-23 an unknown Partner has nothing to edit", async () => {
    expect(await getEditableListing("nope")).toBeNull();
  });
});
