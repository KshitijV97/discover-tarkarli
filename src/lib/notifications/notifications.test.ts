import { describe, expect, it, vi } from "vitest";
import { defaultSettings, type AppSettings } from "@/lib/settings";
import { planDeliveries } from "./plan";
import { renderTemplate } from "./templates";
import { mealSummary } from "./context";
import { notificationsSchema } from "./config";

vi.mock("server-only", () => ({})); // the email channel shares the account email sender

const settings = (patch: (s: AppSettings) => void = () => {}) => {
  const s = structuredClone(defaultSettings);
  s.notifications.recipients.operator = { sms: ["+919000000001"], telegram: ["-1001"], email: [] };
  s.notifications.channels.sms = true;
  s.notifications.recipients.kitchen = { sms: [], telegram: ["-2002"], email: [] };
  patch(s);
  return s;
};
const all = () => true;

describe("templates", () => {
  it("renders vars and blanks unknown ones", () => {
    expect(renderTemplate("Hi {{ name }}, ref {{ref}}{{missing}}", { name: "Asha", ref: "GT-1" })).toBe("Hi Asha, ref GT-1");
  });
});

describe("planDeliveries", () => {
  it("[smoke] routes booking.confirmed to guest SMS + operator Telegram", () => {
    const d = planDeliveries({ event: "booking.confirmed", vars: { guestFirstName: "Asha", reference: "GT-1" }, settings: settings(), guestPhone: "+919876543210", isConfigured: all });
    expect(d.map((x) => `${x.audience}:${x.channel}:${x.to}`)).toEqual([
      "guest:sms:+919876543210",
      "operator:telegram:-1001",
    ]);
    expect(d[0].text).toContain("Hi Asha");
    expect(d.every((x) => !x.skipReason)).toBe(true);
  });

  it("[sanity] marks unconfigured or disabled channels as skipped", () => {
    const d = planDeliveries({
      event: "payment.conflict", vars: {}, guestPhone: "+91x",
      settings: settings((s) => { s.notifications.channels.sms = false; }),
      isConfigured: (c) => c !== "telegram",
    });
    const by = Object.fromEntries(d.map((x) => [x.channel, x.skipReason]));
    expect(by.telegram).toMatch(/not configured/);
    expect(by.sms).toMatch(/disabled/);
  });

  it("never sends Telegram to guests and honours custom routes/templates", () => {
    const d = planDeliveries({
      event: "booking.meals_updated", vars: { reference: "GT-9" }, guestPhone: "+91x", isConfigured: all,
      settings: settings((s) => {
        s.notifications.routes["booking.meals_updated"] = { guest: ["telegram", "sms"], kitchen: ["telegram"] };
        s.notifications.templates["booking.meals_updated.kitchen"] = "Meals changed {{reference}}";
      }),
    });
    expect(d.map((x) => `${x.audience}:${x.channel}`)).toEqual(["guest:sms", "kitchen:telegram"]);
    expect(d[1].text).toBe("Meals changed GT-9");
  });

  it("returns nothing when notifications are disabled", () => {
    expect(planDeliveries({ event: "booking.confirmed", vars: {}, guestPhone: "+91x", isConfigured: all, settings: settings((s) => { s.notifications.enabled = false; }) })).toEqual([]);
  });
});

describe("booking messages stay off WhatsApp (ADR 037)", () => {
  it("[smoke] TC-NTF-13 routes saved before the move go to SMS for guests and Telegram for staff, keeping the rest", () => {
    const n = notificationsSchema.parse({
      channels: { whatsapp: true, sms: true, telegram: true },
      recipients: { operator: { whatsapp: ["+919000000001"], telegram: ["-1001"] } },
      whatsappTemplates: { "booking.confirmed.guest": { name: "x" } },
      routes: {
        "booking.confirmed": { guest: ["whatsapp", "sms"], operator: ["whatsapp", "telegram"] },
        "booking.cancelled": { guest: ["whatsapp"], operator: ["whatsapp"] },
      },
    });
    expect(n.routes["booking.confirmed"]).toEqual({ guest: ["sms"], operator: ["telegram"] });
    expect(n.routes["booking.cancelled"]).toEqual({ guest: ["sms"], operator: ["telegram"] });
    expect(n.recipients.operator.telegram).toEqual(["-1001"]);
    expect(JSON.stringify(n)).not.toMatch(/whatsapp"/);
  });

  it("TC-NTF-14 the allowance reminder is routed even when the saved routes are older than it, and can be switched off", () => {
    const due = (routes: object) => planDeliveries({ event: "whatsapp.allowance", vars: {}, isConfigured: all,
      settings: settings((s) => { s.property.email = "owner@example.com"; s.notifications.routes = notificationsSchema.parse({ routes }).routes; }) })
      .map((x) => `${x.channel}:${x.to}`);
    expect(due({ "booking.pending": { operator: ["telegram"] } })).toEqual(["telegram:-1001", "email:owner@example.com"]);
    expect(due({ "whatsapp.allowance": {} })).toEqual([]);
  });
});

describe("mealSummary", () => {
  it("summarises included and paid meals", () => {
    expect(mealSummary([
      { date: "2026-11-11", mealType: "breakfast", quantity: 2, unitPrice: 0, gstRate: 0, includedFree: true },
      { date: "2026-11-10", mealType: "dinner", quantity: 2, unitPrice: 65000, gstRate: 5, includedFree: false },
      { date: "2026-11-11", mealType: "lunch", quantity: 1, unitPrice: 55000, gstRate: 5, includedFree: false },
    ])).toBe("breakfast included, 1 lunch, 2 dinners");
  });
});
