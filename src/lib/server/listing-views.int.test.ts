import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import { setupTestDb } from "@/test/integration/harness";
import { POST } from "@/app/api/views/[slug]/route";
import { GET as tap } from "@/app/go/[channel]/[slug]/route";
import { resetTapLimiter } from "./enquiry-repo";

const t = setupTestDb();
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1";
const DADA = "dada-vengurlekars-beach-house";

const view = (slug: string, headers: Record<string, string> = {}) =>
  POST(new NextRequest(`http://localhost:3000/api/views/${slug}`, {
    method: "POST", headers: { "user-agent": UA, "x-forwarded-for": "9.9.9.9", "sec-fetch-site": "same-origin", ...headers },
  }), { params: { slug } });
const events = () => t.sql`select * from usage_events order by id`;

beforeEach(() => resetTapLimiter());

describe("listing views", () => {
  it("[sanity] TC-ENQ-11 opening a listing page records one view, and a reload within 10 minutes adds none", async () => {
    expect((await view(DADA)).status).toBe(204);
    expect((await view(DADA)).status).toBe(204);
    const rows = await events();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ partner_id: "00000000-0000-4000-8000-000000000002", meter: "listing_view", channel: "page", src: "detail" });
    await view(DADA, { "x-forwarded-for": "8.8.8.8" });
    expect(await events()).toHaveLength(2);
  });

  it("[sanity] TC-ENQ-11 a view and a tap by the same visitor are two separate counts", async () => {
    await view(DADA);
    await tap(new NextRequest(`http://localhost:3000/go/wa/${DADA}?src=detail`, { headers: { "user-agent": UA, "x-forwarded-for": "9.9.9.9" } }), { params: { channel: "wa", slug: DADA } });
    expect((await events()).map((r) => r.meter)).toEqual(["listing_view", "enquiry_click"]);
  });

  it("[sanity] TC-ENQ-12 crawlers, other websites and hidden or unknown listings add no view", async () => {
    await view(DADA, { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" });
    await view(DADA, { "sec-fetch-site": "cross-site" });
    expect((await view("no-such-partner")).status).toBe(404);
    await t.sql`update partners set status = 'suspended' where slug = ${DADA}`;
    try { expect((await view(DADA)).status).toBe(404); }
    finally { await t.sql`update partners set status = 'active' where slug = ${DADA}`; }
    expect(await events()).toHaveLength(0);
  });

  it("[sanity] TC-ENQ-12 views from one address are capped, and never use up that address's taps", async () => {
    for (let i = 0; i < 35; i++) await view(DADA, { "user-agent": UA + i });
    expect(await events()).toHaveLength(30);
    await tap(new NextRequest(`http://localhost:3000/go/wa/${DADA}`, { headers: { "user-agent": UA, "x-forwarded-for": "9.9.9.9" } }), { params: { channel: "wa", slug: DADA } });
    expect(await events()).toHaveLength(31);
  });

  it("[sanity] TC-ENQ-06 a stored view holds no address or browser", async () => {
    await view(DADA);
    const row = JSON.stringify((await events())[0]);
    expect(row).not.toContain("9.9.9.9");
    expect(row).not.toContain("Mozilla");
  });
});
