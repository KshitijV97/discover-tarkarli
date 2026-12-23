import { describe, expect, it } from "vitest";
import { pickLocale, translator } from "./translate";

describe("languages", () => {
  it("[sanity] TC-I18N-01 uses the choice, then the browser's list, then English", () => {
    expect(pickLocale(undefined, "mr-IN,mr;q=0.9,en;q=0.8")).toBe("mr");
    expect(pickLocale(undefined, "hi")).toBe("hi");
    expect(pickLocale(undefined, "en-IN,hi;q=0.9")).toBe("en");
    expect(pickLocale(undefined, "en;q=0.5,hi;q=0.9")).toBe("hi");
    expect(pickLocale(undefined, "gu-IN,mr;q=0.8,en;q=0.7")).toBe("mr");
    expect(pickLocale(undefined, "mr;q=0,fr")).toBe("en");
    expect(pickLocale(undefined, null)).toBe("en");
    expect(pickLocale("en", "mr-IN")).toBe("en");
    expect(pickLocale("mr", "en-GB")).toBe("mr");
    expect(pickLocale("xx", "hi-IN")).toBe("hi");
  });

  it("TC-I18N-02 fills in numbers and names, and falls back to English", () => {
    const t = translator("hi", { "# nights": "# रातें", "Hi, {name}": "नमस्ते, {name}", "Between # and #": "# से # तक" });
    expect(t.count(3, "night", "nights")).toBe("3 रातें");
    expect(t("Between 10:30 and ₹1,500")).toBe("Between 10:30 and ₹1,500");
    expect(t("Between 10:30 and 1,500")).toBe("10:30 से 1,500 तक");
    expect(t("Hi, {name}", { name: "Room 5" })).toBe("नमस्ते, Room 5");
    expect(t("Not translated 7")).toBe("Not translated 7");
    expect(translator("en", {}).date("2026-12-25")).toBe("Fri, 25 Dec");
    expect(t.date("2026-12-25")).toMatch(/25.*दिस/);
  });
});
