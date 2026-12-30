import { describe, expect, it } from "vitest";
import { activityStart, change, parsePeriod, summarise } from "./activity";

const row = (day: string, views: number, whatsapp = 0, call = 0, pageTaps = 0) => ({ day, views, whatsapp, call, pageTaps });

describe("Partner activity", () => {
  it("TC-ENQ-14 fills quiet days and splits this period from the one before", () => {
    const a = summarise([row("2027-01-10", 3, 1, 1, 1), row("2027-01-04", 2), row("2027-01-03", 5, 2)], "2027-01-10", 7);
    expect(a.days).toHaveLength(7);
    expect(a.days[0]).toMatchObject({ day: "2027-01-04", views: 2 });
    expect(a.days[1].views).toBe(0);
    expect(a.now).toEqual({ views: 5, taps: 2, whatsapp: 1, call: 1, pageTaps: 1 });
    expect(a.before).toMatchObject({ views: 5, taps: 2 });
    expect(activityStart("2027-01-10", 7)).toBe("2026-12-28");
  });
  it("TC-ENQ-14 only offers the known periods, and compares in plain counts", () => {
    expect([parsePeriod("7"), parsePeriod("9999"), parsePeriod(undefined), parsePeriod(["7"])]).toEqual([7, 30, 30, 30]);
    expect(change(5, 3, 30)).toBe("2 more than the 30 days before");
    expect(change(1, 3, 7)).toBe("2 fewer than the 7 days before");
    expect(change(3, 3, 7)).toBe("Same as the 7 days before");
  });
});
