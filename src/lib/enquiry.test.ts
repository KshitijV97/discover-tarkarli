import { describe, expect, it } from "vitest";
import { dedupeBucket, dedupeMaterial, isUncountedRequest, parseSource, saltDay, trackedLink } from "./enquiry";

const CHROME = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1";

describe("enquiry tracking rules", () => {
  it("[sanity] TC-ENQ-05 does not count crawlers, previews, HEAD requests or empty agents", () => {
    expect(isUncountedRequest("GET", CHROME)).toBe(false);
    expect(isUncountedRequest("HEAD", CHROME)).toBe(true);
    expect(isUncountedRequest("GET", null)).toBe(true);
    expect(isUncountedRequest("GET", "")).toBe(true);
    for (const ua of [
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      "WhatsApp/2.23.20.0 A",
      "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
      "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
      "TelegramBot (like TwitterBot)",
      "curl/8.4.0",
      "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0)",
    ]) expect(isUncountedRequest("GET", ua), ua).toBe(true);
  });

  it("[sanity] TC-ENQ-02 only known sources are kept and links carry no number or text", () => {
    expect(parseSource("card")).toBe("card");
    expect(parseSource("detail")).toBe("detail");
    expect(parseSource("https://evil.example")).toBe("other");
    expect(parseSource(null)).toBe("other");
    expect(trackedLink("whatsapp", "hotel-vedansh", "card")).toBe("/go/wa/hotel-vedansh?src=card");
    expect(trackedLink("call", "hotel-vedansh", "detail")).toBe("/go/call/hotel-vedansh?src=detail");
  });

  it("[sanity] TC-ENQ-03 dedupe material is stable inside a 10-minute bucket and changes after it", () => {
    const base = { ip: "1.2.3.4", userAgent: CHROME, listingId: "L1", channel: "whatsapp" as const };
    const t0 = new Date("2026-12-01T10:00:30Z");
    const sameBucket = new Date("2026-12-01T10:09:59Z");
    const next = new Date("2026-12-01T10:10:00Z");
    expect(dedupeMaterial({ ...base, at: t0 })).toBe(dedupeMaterial({ ...base, at: sameBucket }));
    expect(dedupeMaterial({ ...base, at: t0 })).not.toBe(dedupeMaterial({ ...base, at: next }));
    expect(dedupeBucket(next)).toBe(dedupeBucket(t0) + 1);
    expect(dedupeMaterial({ ...base, at: t0 })).not.toBe(dedupeMaterial({ ...base, ip: "5.6.7.8", at: t0 }));
    expect(dedupeMaterial({ ...base, at: t0 })).not.toBe(dedupeMaterial({ ...base, channel: "call", at: t0 }));
    expect(saltDay(t0)).toBe("2026-12-01");
  });
});
