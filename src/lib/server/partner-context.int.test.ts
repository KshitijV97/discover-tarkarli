import { describe, expect, it } from "vitest";
import { currentPartnerId, partnerSql, withPartner, withPlatform } from "./db";
import { DEFAULT_PARTNER_ID, resolvePartner } from "./partner-context";
import { setupTestDb } from "@/test/integration/harness";

setupTestDb(); // withPartner opens a real transaction

const A = "00000000-0000-4000-8000-000000000002";
const B = "00000000-0000-4000-8000-000000000003";

describe("Partner context", () => {
  it("[sanity] TC-TEN-18 resolvePartner serves Partner #1 until plan 03, and outside any scope there is no Partner", async () => {
    expect(await resolvePartner()).toBe(DEFAULT_PARTNER_ID);
    expect(() => currentPartnerId()).toThrow(/No Partner scope/);
    expect(() => partnerSql()).toThrow(/No Partner scope/);
  });

  it("[sanity] TC-TEN-18 withPartner sets the Partner for everything awaited inside it, including nested calls", async () => {
    await withPartner(A, async () => {
      expect(currentPartnerId()).toBe(A);
      await Promise.resolve();
      expect(currentPartnerId()).toBe(A);
      await withPartner(A, async () => expect(currentPartnerId()).toBe(A));
    });
    expect(() => currentPartnerId()).toThrow(/No Partner scope/); // and it does not leak out
  });

  it("[sanity] TC-TEN-18 two requests running at once each see their own Partner", async () => {
    const seen = await Promise.all([A, B].map((p) => withPartner(p, async () => {
      await new Promise((r) => setTimeout(r, 5));
      return currentPartnerId();
    })));
    expect(seen).toEqual([A, B]);
  });

  it("[sanity] TC-TEN-18 switching Partner inside a request is refused", async () => {
    await withPartner(A, async () => {
      expect(() => withPartner(B, async () => undefined)).toThrow(/one Partner/);
    });
  });

  it("[sanity] TC-TEN-18 a platform scope has no Partner: Partner data cannot be reached from it", async () => {
    await withPlatform(async () => {
      expect(() => currentPartnerId()).toThrow(/platform scope/);
      expect(() => partnerSql()).toThrow(/platform scope/);
    });
  });
});
