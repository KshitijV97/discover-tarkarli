import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import { setupTestDb } from "@/test/integration/harness";
import { GET, HEAD } from "@/app/go/[channel]/[slug]/route";
import { dedupeKey, recordEnquiryClick, resetTapLimiter } from "./enquiry-repo";

const t = setupTestDb();
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1";
const DADA = "dada-vengurlekars-beach-house";

const req = (path: string, headers: Record<string, string> = {}) =>
  new NextRequest(`http://localhost:3000${path}`, { headers: { "user-agent": UA, "x-forwarded-for": "9.9.9.9", ...headers } });
const go = (channel: string, slug: string, qs = "?src=card", headers?: Record<string, string>) =>
  GET(req(`/go/${channel}/${slug}${qs}`, headers), { params: { channel, slug } });
const events = () => t.sql`select * from usage_events order by id`;

beforeEach(() => resetTapLimiter());

describe("tracked WhatsApp link", () => {
  it("[sanity] TC-ENQ-01 records one enquiry_click and 302s to wa.me with the listing's number and text", async () => {
    const res = await go("wa", DADA);
    expect(res.status).toBe(302);
    const loc = res.headers.get("location")!;
    expect(loc.startsWith("https://wa.me/917620342785?text=")).toBe(true);
    expect(decodeURIComponent(loc.split("text=")[1])).toContain("Dada Vengurlekar's Beach House");
    const rows = await events();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ meter: "enquiry_click", channel: "whatsapp", src: "card" });
  });

  it("[sanity] TC-ENQ-02 query parameters cannot change the destination", async () => {
    const res = await go("wa", DADA, "?src=https://evil.example&to=https://evil.example&phone=1&text=x&url=https://evil.example");
    expect(res.headers.get("location")!.startsWith("https://wa.me/917620342785?text=")).toBe(true);
    expect((await events())[0].src).toBe("other");
  });

  it("[sanity] TC-ENQ-03 the same visitor within 10 minutes counts once, after 10 minutes twice", async () => {
    const base = { partnerId: "00000000-0000-4000-8000-000000000002", channel: "whatsapp" as const, src: "card" as const, ip: "1.1.1.1", userAgent: UA };
    const [{ id: listingId }] = await t.sql`select id from listings where title like 'Dada%'`;
    const at = (iso: string) => new Date(iso);
    expect(await recordEnquiryClick({ ...base, listingId, at: at("2026-12-01T10:00:05Z") })).toBe(true);
    expect(await recordEnquiryClick({ ...base, listingId, at: at("2026-12-01T10:09:50Z") })).toBe(false);
    expect(await recordEnquiryClick({ ...base, listingId, at: at("2026-12-01T10:10:05Z") })).toBe(true);
    expect(await events()).toHaveLength(2);
    // a different visitor in the same window is a separate tap
    expect(await recordEnquiryClick({ ...base, ip: "2.2.2.2", listingId, at: at("2026-12-01T10:00:05Z") })).toBe(true);
  });

  it("[sanity] TC-ENQ-03 the dedupe key changes with the day's salt", () => {
    const p = { ip: "1.1.1.1", userAgent: UA, listingId: "L", channel: "whatsapp" as const };
    expect(dedupeKey({ ...p, at: new Date("2026-12-01T10:00:00Z") })).not.toBe(dedupeKey({ ...p, at: new Date("2026-12-02T10:00:00Z") }));
  });

  it("[sanity] TC-ENQ-04 a failing event write never blocks the redirect", async () => {
    await t.sql`alter table usage_events rename to usage_events_off`;
    try {
      const res = await go("wa", DADA);
      expect(res.status).toBe(302);
      expect(res.headers.get("location")).toContain("wa.me/917620342785");
    } finally {
      await t.sql`alter table usage_events_off rename to usage_events`;
    }
  });

  it("[sanity] TC-ENQ-05 HEAD requests, crawlers and preview fetchers redirect but are not counted", async () => {
    expect((await HEAD(req(`/go/wa/${DADA}`), { params: { channel: "wa", slug: DADA } })).status).toBe(302);
    expect((await go("wa", DADA, "?src=card", { "user-agent": "WhatsApp/2.23.20.0 A" })).status).toBe(302);
    expect((await go("wa", DADA, "?src=card", { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" })).status).toBe(302);
    expect(await events()).toHaveLength(0);
  });

  it("[sanity] TC-ENQ-06 usage_events has no column that can hold an IP, user agent or visitor identifier", async () => {
    const cols = await t.sql`select column_name from information_schema.columns where table_name = 'usage_events' and table_schema = ${t.schema}`;
    expect(cols.map((c) => c.column_name).sort()).toEqual(
      ["channel", "dedupe_key", "id", "listing_id", "meter", "occurred_at", "partner_id", "src"]);
    await go("wa", DADA);
    const [row] = await events();
    expect(JSON.stringify(row)).not.toContain("9.9.9.9");
    expect(JSON.stringify(row)).not.toContain("Mozilla");
    expect(row.dedupe_key).toMatch(/^[0-9a-f]{64}$/);
  });

  it("[sanity] TC-ENQ-07 hidden or suspended Partners and unknown links return 404 and record nothing", async () => {
    await t.sql`update partners set status = 'suspended' where slug = ${DADA}`;
    expect((await go("wa", DADA)).status).toBe(404);
    await t.sql`update partners set status = 'active' where slug = ${DADA}`;
    await t.sql`update listings set status = 'draft' where title like 'Dada%'`;
    expect((await go("wa", DADA)).status).toBe(404);
    await t.sql`update listings set status = 'published' where title like 'Dada%'`;
    expect((await go("wa", "no-such-partner")).status).toBe(404);
    expect((await go("sms", DADA)).status).toBe(404);
    expect(await events()).toHaveLength(0);
  });

  it("[sanity] TC-ENQ-01 the call link redirects to tel: and records a call tap", async () => {
    const res = await go("call", DADA, "?src=detail");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("tel:+917620342785");
    expect((await events())[0]).toMatchObject({ channel: "call", src: "detail" });
  });

  it("[sanity] a script hammering from one IP is capped, yet every request still redirects", async () => {
    let last = 0;
    for (let i = 0; i < 35; i++) {
      last = (await go("wa", DADA, `?src=card`, { "user-agent": UA + i })).status;
    }
    expect(last).toBe(302);
    expect(await events()).toHaveLength(30);
  });
});
