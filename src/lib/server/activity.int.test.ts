import { describe, expect, it } from "vitest";
import { setupTestDb } from "@/test/integration/harness";
import { getActivity } from "./activity-repo";

const t = setupTestDb();
const DADA = "00000000-0000-4000-8000-000000000002";
const VEDANSH = "00000000-0000-4000-8000-000000000003";
let n = 0;
const add = (partner: string, at: string, meter: string, channel: string, src = "detail") =>
  t.sql`insert into usage_events (partner_id, meter, channel, src, occurred_at, dedupe_key) values (${partner}, ${meter}, ${channel}, ${src}, ${at}, ${"act-" + n++})`;

describe("activity page numbers", () => {
  it("[sanity] TC-ENQ-15 counts by Indian calendar day, for this Partner only", async () => {
    await add(DADA, "2027-01-09T18:29:00Z", "listing_view", "page"); // 23:59 on the 9th in India
    await add(DADA, "2027-01-09T18:31:00Z", "listing_view", "page"); // 00:01 on the 10th
    await add(DADA, "2027-01-10T05:00:00Z", "enquiry_click", "whatsapp");
    await add(DADA, "2027-01-10T05:01:00Z", "enquiry_click", "call", "card");
    await add(DADA, "2027-01-01T05:00:00Z", "listing_view", "page"); // the week before
    await add(VEDANSH, "2027-01-10T05:00:00Z", "listing_view", "page");
    const a = await getActivity(DADA, 7, new Date("2027-01-10T10:00:00Z"));
    expect(a.days.slice(-2)).toEqual([
      { day: "2027-01-09", views: 1, whatsapp: 0, call: 0, pageTaps: 0 },
      { day: "2027-01-10", views: 1, whatsapp: 1, call: 1, pageTaps: 1 },
    ]);
    expect(a.now).toEqual({ views: 2, taps: 2, whatsapp: 1, call: 1, pageTaps: 1 });
    expect(a.before.views).toBe(1);
  });
});
