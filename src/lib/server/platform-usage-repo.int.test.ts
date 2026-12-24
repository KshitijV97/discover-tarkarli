import { describe, expect, it } from "vitest";
import { setupTestDb } from "@/test/integration/harness";
import { runDailyJobs } from "./daily-jobs";
import { rollUpUsage } from "./platform-usage-repo";

const t = setupTestDb();
const P1 = "00000000-0000-4000-8000-000000000001";
const P2 = "00000000-0000-4000-8000-000000000002";
const NOW = new Date("2027-02-10T02:30:00Z"); // 08:00 in India, when the daily job runs

let k = 0;
const event = (partner: string, at: string, kind: "view" | "whatsapp" | "call" = "view", src = "detail") => t.sql`
  insert into usage_events (partner_id, meter, channel, src, occurred_at, dedupe_key)
  values (${partner}, ${kind === "view" ? "listing_view" : "enquiry_click"}, ${kind === "view" ? "page" : kind}, ${src}, ${at}, ${"k" + k++})`;
const daily = async () => (await t.sql`select * from usage_daily order by day, partner_id, meter, channel, src`)
  .map((r) => [r.partner_id === P1 ? "P1" : "P2", r.day, r.channel, r.src, r.n]);
const raw = async () => (await t.sql`select count(*)::int as n from usage_events`)[0].n;

describe("daily usage totals", () => {
  it("[sanity] TC-ENQ-09 totals are per Partner, Indian day and kind; today is left out until it is over", async () => {
    await event(P2, "2027-02-08T18:29:00Z"); // 23:59 on the 8th in India
    await event(P2, "2027-02-08T18:31:00Z"); // 00:01 on the 9th in India
    await event(P2, "2027-02-09T06:00:00Z");
    await event(P2, "2027-02-09T06:00:00Z", "whatsapp", "card");
    await event(P2, "2027-02-09T06:00:00Z", "whatsapp", "detail");
    await event(P1, "2027-02-09T06:00:00Z", "call");
    await event(P2, "2027-02-09T18:31:00Z"); // already the 10th in India
    await rollUpUsage(NOW);
    expect(await daily()).toEqual([
      ["P2", "2027-02-08", "page", "detail", 1],
      ["P1", "2027-02-09", "call", "detail", 1],
      ["P2", "2027-02-09", "whatsapp", "card", 1],
      ["P2", "2027-02-09", "whatsapp", "detail", 1],
      ["P2", "2027-02-09", "page", "detail", 2],
    ]);
  });

  it("[sanity] TC-ENQ-09 running it twice changes nothing, and days missed while it was off are filled in", async () => {
    await event(P2, "2027-02-05T06:00:00Z");
    await rollUpUsage(new Date("2027-02-06T02:30:00Z"));
    await event(P2, "2027-02-06T06:00:00Z");
    await event(P2, "2027-02-08T06:00:00Z");
    await rollUpUsage(NOW);
    const once = await daily();
    expect(once.map((r) => [r[1], r[4]])).toEqual([["2027-02-05", 1], ["2027-02-06", 1], ["2027-02-08", 1]]);
    await rollUpUsage(NOW);
    expect(await daily()).toEqual(once);
  });

  it("[sanity] TC-ENQ-13 raw events go after 13 months, and their totals stay", async () => {
    await event(P2, "2026-01-09T18:29:00Z"); // 9 January in India: past 13 months on 10 February 2027
    await event(P2, "2026-01-09T18:31:00Z"); // 10 January: kept
    await rollUpUsage(NOW);
    expect(await raw()).toBe(1);
    await rollUpUsage(NOW);
    expect((await daily()).map((r) => [r[1], r[4]])).toEqual([["2026-01-09", 1], ["2026-01-10", 1]]);
  });

  it("[sanity] TC-ENQ-13 the daily job does it for every Partner, not only the one the site runs", async () => {
    const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000).toISOString();
    await event(P1, twoDaysAgo);
    await event(P2, twoDaysAgo);
    await runDailyJobs();
    expect((await daily()).map((r) => r[0])).toEqual(["P1", "P2"]);
  });

  it("[sanity] TC-ENQ-13 a problem with one Partner's jobs never stops the totals", async () => {
    await event(P2, new Date(Date.now() - 2 * 86_400_000).toISOString());
    await t.sql`alter table booking_meals rename to booking_meals_off`;
    try { await expect(runDailyJobs()).rejects.toThrow(); }
    finally { await t.sql`alter table booking_meals_off rename to booking_meals`; }
    expect(await daily()).toHaveLength(1);
  });

  it("[sanity] TC-ENQ-13 a problem with the totals never stops the other daily jobs", async () => {
    await t.sql`alter table usage_daily rename to usage_daily_off`;
    try { expect(await runDailyJobs()).toMatchObject({ expired: 0, usageRolledUp: false }); }
    finally { await t.sql`alter table usage_daily_off rename to usage_daily`; }
  });
});
