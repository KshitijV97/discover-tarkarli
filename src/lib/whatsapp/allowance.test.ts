import { describe, expect, it } from "vitest";
import { defaultSettings, parseSettings } from "@/lib/settings";
import { allowanceMonth, refusal, type AllowanceUse } from "./allowance";

const rules = defaultSettings.whatsapp;
const use = (used: number, platformUsed = 0): AllowanceUse => ({ used, platformUsed });

describe("the monthly WhatsApp allowance", () => {
  it("TC-WAA-30 defaults: 1,000 a month, reminder at 950, 700 kept for the Partner, months in India time", () => {
    expect(rules).toEqual({ monthlyLimit: 1000, reminderAt: 950, partnerShare: 700, timezone: "Asia/Kolkata" });
  });

  it("TC-WAA-31 replies stop at 950, short handovers at 1,000", () => {
    const reply = { kind: "reply", forPlatform: false } as const, handover = { kind: "handover", forPlatform: false } as const;
    expect(refusal(use(949), rules, reply)).toBeNull();
    expect(refusal(use(950), rules, reply)).toBe("handover_only");
    expect(refusal(use(950), rules, handover)).toBeNull();
    expect(refusal(use(999), rules, handover)).toBeNull();
    expect(refusal(use(1000), rules, handover)).toBe("limit_reached");
    expect(refusal(use(1000), rules, reply)).toBe("limit_reached");
  });

  it("TC-WAA-32 Platform chats get only what is not kept for the Partner; the Partner may use everything", () => {
    const platform = { kind: "reply", forPlatform: true } as const;
    expect(refusal(use(299, 299), rules, platform)).toBeNull();
    expect(refusal(use(300, 300), rules, platform)).toBe("platform_share_used");
    expect(refusal(use(300, 300), rules, { ...platform, kind: "handover" })).toBe("platform_share_used");
    expect(refusal(use(900, 0), rules, { kind: "reply", forPlatform: false })).toBeNull();
  });

  it("TC-WAA-33 a month starts at midnight in the account's time zone, across a year end too", () => {
    expect(allowanceMonth(new Date("2026-12-31T18:29:59Z"), "Asia/Kolkata")).toEqual({
      key: "2026-12", start: new Date("2026-11-30T18:30:00Z"), nextStart: "2027-01-01" });
    expect(allowanceMonth(new Date("2026-12-31T18:30:00Z"), "Asia/Kolkata")).toEqual({
      key: "2027-01", start: new Date("2026-12-31T18:30:00Z"), nextStart: "2027-02-01" });
  });

  it("TC-WAA-34 a limit above Meta's free 1,000 or an unknown time zone is not accepted", () => {
    const quiet = console.warn; console.warn = () => {};
    try {
      expect(parseSettings([{ key: "whatsapp", value: { monthlyLimit: 5000 } }]).whatsapp).toEqual(rules);
      expect(parseSettings([{ key: "whatsapp", value: { timezone: "India" } }]).whatsapp).toEqual(rules);
    } finally { console.warn = quiet; }
    expect(parseSettings([{ key: "whatsapp", value: { partnerShare: 800 } }]).whatsapp.partnerShare).toBe(800);
  });
});
