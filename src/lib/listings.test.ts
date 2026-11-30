import { describe, expect, it } from "vitest";
import { acLabel, enquiryText, priceFromLabel, roomsLabel, telLink, whatsappLink } from "./listings";

describe("listing helpers", () => {
  it("[sanity] TC-LST-13 builds a wa.me link with the pre-filled text and digits only", () => {
    const url = whatsappLink("+91 76203 42785", enquiryText("Dada Vengurlekar's Beach House"))!;
    expect(url.startsWith("https://wa.me/917620342785?text=")).toBe(true);
    expect(decodeURIComponent(url.split("text=")[1])).toContain("Dada Vengurlekar's Beach House");
  });

  it("[sanity] TC-LST-14 returns no contact link when a Partner has no number", () => {
    expect(whatsappLink(null, "hi")).toBeNull();
    expect(telLink("")).toBeNull();
    expect(telLink("+919321879106")).toBe("tel:+919321879106");
  });

  it("[sanity] TC-LST-15 shows honest labels when facts are unknown", () => {
    expect(priceFromLabel(null)).toBe("Ask for rates");
    expect(priceFromLabel(250000)).toContain("2,500");
    expect(roomsLabel(null)).toBeNull();
    expect(roomsLabel(4)).toBe("4 rooms");
    expect(roomsLabel(1)).toBe("1 room");
    expect(acLabel("non_ac")).toBe("Non-AC");
    expect(acLabel(null)).toBeNull();
  });
});
