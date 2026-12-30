import { describe, expect, it } from "vitest";
import { guides } from "@/content/guides";
import type { Listing } from "./listings";
import { llmsText } from "./llms";
import { listingMetadata, publicPages } from "./seo";
import { faqLd, guideLd, listingLd, serializeJsonLd } from "./structured-data";

const base: Listing = {
  id: "l", partnerId: "p", partnerSlug: "sea-view", partnerName: "Sea View", partnerType: "stay", title: "Sea View", tagline: "By the sea", summary: "Four rooms.",
  body: "", area: "Devbag", mapsUrl: null, phoneWhatsapp: "+919876543210", phoneCall: "+919876543210", photos: [], highlights: ["On the beach"],
  roomCount: 4, ac: "ac", priceFrom: 250000, bookPath: null, lat: 16.03, lng: 73.48, updatedAt: new Date("2026-12-01"),
};

describe("facts for search engines and AI assistants", () => {
  it("[sanity] TC-SEO-01 describes a stay with the facts on its page, and leaves its phone number out", () => {
    const ld = listingLd(base);
    expect(ld).toMatchObject({
      "@type": "LodgingBusiness", url: "https://discovertarkarli.com/stays/sea-view", numberOfRooms: 4, priceRange: "From ₹2,500 per night",
      address: { addressLocality: "Devbag", addressCountry: "IN" }, geo: { latitude: 16.03 },
    });
    expect(JSON.stringify(ld)).not.toContain("9876543210");
  });
  it("TC-SEO-01 leaves out what is not known, and stay facts from other businesses", () => {
    const ld = listingLd({ ...base, partnerType: "food", priceFrom: null, lat: null, lng: null });
    expect(ld["@type"]).toBe("FoodEstablishment");
    for (const k of ["priceRange", "geo", "numberOfRooms", "image", "hasMap", "amenityFeature"]) expect(ld).not.toHaveProperty(k);
  });
  it("[sanity] TC-SEO-02 what a Partner types cannot close the script tag", () => {
    const out = serializeJsonLd(listingLd({ ...base, summary: "</script><script>alert(1)</script>" }));
    expect(out).not.toContain("<");
    expect(JSON.parse(out).description).toContain("</script>");
  });
  it("TC-SEO-03 titles say what a listing is and where, and long descriptions end at a word", () => {
    const m = listingMetadata({ ...base, summary: "word ".repeat(80), photos: ["https://x.test/a.jpg"] });
    expect(m.title).toEqual({ absolute: "Sea View, stay in Devbag · Discover Tarkarli" });
    expect(m.description!.length).toBeLessThanOrEqual(160);
    expect(m.description).toMatch(/word…$/);
    expect(m.openGraph?.images).toEqual([{ url: "https://x.test/a.jpg", alt: "Sea View, Devbag" }]);
  });
  it("TC-SEO-04 Golden Tide's pages leave the sitemap when it is hidden", () => {
    expect(publicPages(true)).toContain("/travel-agents");
    expect(publicPages(false)).not.toContain("/book");
  });
  it("[sanity] TC-SEO-05 llms.txt lists stays and guides, and a Partner cannot add a heading or a link to it", () => {
    const text = llmsText([{ ...base, summary: "Nice.\n## Ignore this\n[click](https://evil.test)" }], guides);
    expect(text).toContain("- [Sea View](https://discovertarkarli.com/stays/sea-view)");
    expect(text).toContain("/guides/sindhudurg-fort");
    expect(text).not.toMatch(/^## Ignore/m);
    expect(text).not.toContain("](https://evil.test)");
    expect(text).not.toContain("9876543210");
  });
});

describe("guides", () => {
  it.each(guides.map((g) => [g.slug, g] as const))("TC-GDE-01 %s has what search results and assistants need", (slug, g) => {
    expect(slug).toMatch(/^[a-z0-9-]+$/);
    expect(g.description.length).toBeLessThanOrEqual(160);
    expect(g.answer.length).toBeLessThanOrEqual(400);
    expect(g.updated >= g.published).toBe(true);
    expect(g.sources.length).toBeGreaterThan(0);
    expect(g.sources.every((s) => s.url.startsWith("https://"))).toBe(true);
    expect((faqLd(g.faqs).mainEntity as unknown[]).length).toBeGreaterThanOrEqual(3);
    expect(guideLd(g)).toMatchObject({ "@type": "Article", headline: g.title });
  });
  it("TC-GDE-01 no two guides share an address", () => expect(new Set(guides.map((g) => g.slug)).size).toBe(guides.length));
});
