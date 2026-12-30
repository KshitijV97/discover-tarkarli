import { describe, expect, it } from "vitest";
import { inviteMessage, inviteSchema, shareOnWhatsApp } from "./invite";
import { passkeyErrorText } from "./passkey-errors";

describe("inviteSchema", () => {
  it("TC-STF-50 lower-cases the email and turns the role into the access to give", () => {
    expect(inviteSchema.parse({ email: " Owner@Example.com ", name: " ", role: "owner", partner: "hotel-vedansh" }))
      .toEqual({ email: "owner@example.com", name: undefined, access: { kind: "partner", slug: "hotel-vedansh", role: "owner" } });
    // A Partner left over in the form never turns a platform invite into a Partner one, or the reverse.
    expect(inviteSchema.parse({ email: "a@b.co", role: "platform", partner: "hotel-vedansh" }).access).toEqual({ kind: "platform" });
  });
  it("TC-STF-50 refuses a bad email, an unknown role and a Partner role without a Partner", () => {
    expect(inviteSchema.safeParse({ email: "nope", role: "platform" }).success).toBe(false);
    expect(inviteSchema.safeParse({ email: "a@b.co", role: "root" }).success).toBe(false);
    expect(inviteSchema.safeParse({ email: "a@b.co", role: "staff" }).success).toBe(false);
  });
});

describe("inviteMessage", () => {
  const base = { email: "a@b.co", link: "https://x.test/setup/tok", place: "Hotel Vedansh", hours: 24 };
  it("TC-STF-51 carries the link, and mentions Google only when it is on", () => {
    const off = inviteMessage({ ...base, name: "Asha Rane", google: false });
    expect(off.text).toContain("Hi Asha,");
    expect(off.text).toContain(base.link);
    expect(off.text).not.toContain("Google");
    expect(off.subject).not.toContain("tok");
    expect(inviteMessage({ ...base, google: true }).text).toContain("using a@b.co");
  });
  it("TC-STF-51 the WhatsApp share link keeps the whole message", () => {
    const { text } = inviteMessage({ ...base, google: false });
    expect(new URL(shareOnWhatsApp(text)).searchParams.get("text")).toBe(text);
    // TC-STF-59: with a number it opens that person's chat; a bad number falls back to choosing the chat.
    expect(shareOnWhatsApp(text, "98765 43210")).toMatch(/^https:\/\/wa\.me\/919876543210\?text=/);
    expect(shareOnWhatsApp(text, "12")).toBe(shareOnWhatsApp(text));
  });
});

describe("passkeyErrorText", () => {
  it("TC-STF-52 explains a refused passkey, even when an extension drops the error name", () => {
    const raw = "The operation either timed out or was not allowed.";
    for (const name of ["NotAllowedError", "Error"]) {
      expect(passkeyErrorText({ name, message: raw }, "sign-in")).toContain("turn it on from your account page");
      expect(passkeyErrorText({ name, message: raw }, "add")).toBe("Cancelled. Nothing was added.");
    }
    expect(passkeyErrorText(new Error("Other"), "sign-in")).toBe("Other");
  });
});
