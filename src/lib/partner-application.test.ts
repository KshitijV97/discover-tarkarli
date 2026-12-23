import { describe, expect, it } from "vitest";
import { decisionMessage, newApplicationMessage } from "./application-messages";
import { enquiryText, listingPath, priceFromLabel } from "./listings";
import { checkApplication, checkListing, freeSlug, listingToForm, readForm, slugify, type ApplicationForm } from "./partner-application";

const good: ApplicationForm = {
  businessName: "Sai Boat Trips", partnerType: "experience", contactName: "Sai", area: "Devbag", phoneWhatsapp: "98765 43210",
  tagline: "Backwater and dolphin trips", summary: "Two-hour backwater trips from Devbag jetty with a local crew.", highlights: "Life jackets\n\n Local crew ",
};
const errors = (f: ApplicationForm) => { const r = checkApplication(f); return r.ok ? {} : r.errors; };

describe("checkApplication", () => {
  it("TC-ONB-01 accepts a complete form and normalises phone and highlights", () => {
    const r = checkApplication(good);
    expect(r.ok && r.details).toMatchObject({ phoneWhatsapp: "+919876543210", highlights: ["Life jackets", "Local crew"], body: "", address: "" });
  });
  it("TC-ONB-01 names every missing or wrong field", () => {
    expect(Object.keys(errors({})).sort()).toEqual(["area", "businessName", "contactName", "partnerType", "phoneWhatsapp", "summary", "tagline"]);
    expect(errors({ ...good, phoneWhatsapp: "12345" }).phoneWhatsapp).toMatch(/valid phone/);
    expect(errors({ ...good, priceFrom: "two thousand" }).priceFrom).toMatch(/rupees/);
    expect(errors({ ...good, highlights: "a\nb\nc\nd\ne\nf\ng" }).highlights).toMatch(/6/);
    expect(errors({ ...good, businessName: "मालवणी" }).businessName).toMatch(/English/);
  });
  it("TC-ONB-02 only accepts Google Maps links, since the link becomes public", () => {
    for (const mapsUrl of ["https://maps.app.goo.gl/abc", "https://www.google.com/maps/place/x", "https://maps.google.co.in/?q=1"]) expect(errors({ ...good, mapsUrl })).toEqual({});
    for (const mapsUrl of ["javascript:alert(1)", "http://maps.app.goo.gl/x", "https://maps.app.goo.gl.evil.test/x", "https://www.google.com/url?q=https://evil.test", "https://google.com@evil.test/maps"]) {
      expect(errors({ ...good, mapsUrl }).mapsUrl, mapsUrl).toBeTruthy();
    }
  });
  it("TC-ONB-01 room facts count only for a stay", () => {
    const r = checkApplication({ ...good, roomCount: "abc", ac: "ac" });
    expect(r.ok && [r.details.roomCount, r.details.ac]).toEqual([undefined, undefined]);
    expect(errors({ ...good, partnerType: "stay", roomCount: "abc" }).roomCount).toBeTruthy();
  });
});

describe("checkListing", () => {
  const listing: ApplicationForm = { area: "Tarkarli", phoneWhatsapp: "+917620342785", tagline: "Right on the beach", summary: "Four simple rooms in a tiled family house on the beach.", priceFrom: "2500" };

  it("TC-LST-19 checks a Partner's own edits with the application's rules, ignoring name and kind", () => {
    const r = checkListing({ ...listing, businessName: "Taj Mahal Palace", partnerType: "food", roomCount: "4", ac: "non_ac" }, "stay");
    expect(r.ok && r.details).toEqual({ area: "Tarkarli", phoneWhatsapp: "+917620342785", tagline: "Right on the beach", summary: listing.summary, body: "", highlights: [], roomCount: 4, ac: "non_ac", priceFrom: "2500" });
    const bad = checkListing({ ...listing, mapsUrl: "https://evil.test", priceFrom: "-5", tagline: "" }, "stay");
    expect(!bad.ok && Object.keys(bad.errors).sort()).toEqual(["mapsUrl", "priceFrom", "tagline"]);
  });

  it("TC-LST-19 drops room facts for anything that is not a stay", () => {
    const r = checkListing({ ...listing, roomCount: "abc", ac: "ac" }, "food");
    expect(r.ok && [r.details.roomCount, r.details.ac]).toEqual([undefined, undefined]);
  });

  it("TC-LST-20 fills the form from a listing, with rates in rupees and one highlight per line", () => {
    expect(listingToForm({
      area: "Tarkarli", mapsUrl: null, phoneWhatsapp: "+917620342785", phoneCall: null, tagline: "T", summary: "S", body: "",
      highlights: ["On the beach", "Family run"], roomCount: 4, ac: "non_ac", priceFrom: 249950,
    })).toEqual({ area: "Tarkarli", phoneWhatsapp: "+917620342785", tagline: "T", summary: "S", highlights: "On the beach\nFamily run", roomCount: "4", ac: "non_ac", priceFrom: "2499.50" });
  });
});

describe("form and slug helpers", () => {
  it("TC-LST-24 keeps paragraphs: browsers send line breaks as CRLF", () => {
    expect(readForm((n) => (n === "body" ? "One\r\n\r\nTwo" : undefined)).body).toBe("One\n\nTwo");
  });
  it("TC-ONB-03 keeps known fields only", () => {
    const data: Record<string, unknown> = { businessName: "  A  ", status: "approved", area: "", summary: "x".repeat(9000) };
    const f = readForm((n) => data[n]);
    expect(Object.keys(f)).toEqual(["businessName", "summary"]);
    expect(f.businessName).toBe("A");
    expect(f.summary).toHaveLength(4000);
  });
  it("TC-ONB-04 makes a readable slug and avoids taken ones", () => {
    expect(slugify("Dada Vengurlekar's  Café & Stay!")).toBe("dada-vengurlekars-cafe-stay");
    expect(freeSlug("Sea View", [])).toBe("sea-view");
    expect(freeSlug("Sea View", ["sea-view", "sea-view-2", "sea-view-resort"])).toBe("sea-view-3");
  });
  it("TC-ONB-05 words a listing for its kind of business", () => {
    expect(listingPath({ partnerSlug: "x", partnerType: "stay" })).toBe("/stays/x");
    expect(listingPath({ partnerSlug: "x", partnerType: "food" })).toBe("/local/x");
    expect(priceFromLabel(50000, "experience")).not.toContain("night");
    expect(enquiryText("X", "shop")).not.toContain("rooms");
  });
  it("TC-ONB-06 emails carry the right link, and a name cannot break the subject line", () => {
    expect(newApplicationMessage("A\r\nBcc: x@y.z", "https://s.test").subject).not.toMatch(/[\r\n]/);
    expect(decisionMessage({ kind: "approve", business: "A", path: "/local/a", site: "https://s.test" }).text).toContain("https://s.test/local/a");
    expect(decisionMessage({ kind: "changes", business: "A", note: "Fix the phone", site: "https://s.test" }).text).toContain("Fix the phone");
  });
});
