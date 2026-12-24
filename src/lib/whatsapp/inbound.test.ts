import { describe, expect, it } from "vitest";
import { parseInbound, verifySignature } from "./inbound";

/** Shaped like Meta's documented example payload (messages webhook, Cloud API). */
const payload = (messages: unknown[], contacts: unknown[] = [CONTACT], phone_number_id = "106540352242922") => ({
  object: "whatsapp_business_account",
  entry: [{ id: "102290129340398", changes: [{ field: "messages", value: {
    messaging_product: "whatsapp", metadata: { display_phone_number: "15550783881", phone_number_id }, contacts, messages,
  } }] }],
});
const CONTACT = { profile: { name: "Asha" }, wa_id: "919876543210", user_id: "IN.13491208655302741918" };
const FROM = { from: "919876543210", from_user_id: "IN.13491208655302741918", id: "wamid.A", timestamp: "1749416383" };
const text = { ...FROM, type: "text", text: { body: "2 rooms, 26 to 28 Dec?" } };
const one = (m: object) => parseInbound(payload([{ ...FROM, ...m }]))[0];

describe("parseInbound", () => {
  it("TC-WAA-01 reads a text message with its number, guest and time", () => {
    expect(parseInbound(payload([text]))).toEqual([{
      phoneNumberId: "106540352242922", messageId: "wamid.A", userId: "IN.13491208655302741918",
      phone: "+919876543210", name: "Asha", kind: "text", text: "2 rooms, 26 to 28 Dec?",
      sentAt: new Date("2025-06-08T20:59:43Z"),
    }]);
  });

  it("TC-WAA-02 a guest with a WhatsApp username has no phone number and is still read", () => {
    const { from: _from, ...m } = text;
    const { wa_id: _waId, ...contact } = CONTACT;
    expect(parseInbound(payload([m], [contact]))[0]).toMatchObject({ userId: "IN.13491208655302741918", phone: null, name: "Asha" });
  });

  it("TC-WAA-02 without Meta's user id, the phone number identifies the guest", () => {
    const { from_user_id: _id, ...m } = text;
    expect(parseInbound(payload([m], []))[0]).toMatchObject({ userId: "919876543210", phone: "+919876543210", name: null });
  });

  it("TC-WAA-03 keeps the words of buttons, lists and captions, and the kind of everything else", () => {
    expect(one({ type: "button", button: { text: "Yes", payload: "Yes" } })).toMatchObject({ kind: "button", text: "Yes" });
    expect(one({ type: "interactive", interactive: { type: "button_reply", button_reply: { id: "1", title: "Book" } } })).toMatchObject({ kind: "interactive", text: "Book" });
    expect(one({ type: "interactive", interactive: { type: "list_reply", list_reply: { id: "1", title: "Sea Breeze" } } })).toMatchObject({ text: "Sea Breeze" });
    expect(one({ type: "image", image: { id: "9", caption: "This room?" } })).toMatchObject({ kind: "image", text: "This room?" });
    expect(one({ type: "audio", audio: { id: "9" } })).toMatchObject({ kind: "audio", text: null });
    expect(one({ type: "something_new" })).toMatchObject({ kind: "something_new", text: null });
  });

  it("TC-WAA-04 reads every message of a batch, matching each guest's name, and skips only what it cannot read", () => {
    const other = { ...text, id: "wamid.B", from: "447700900123", from_user_id: "GB.22" };
    const got = parseInbound(payload([text, { type: "text" }, other], [CONTACT, { profile: { name: "Tom" }, user_id: "GB.22" }]));
    expect(got.map((m) => [m.messageId, m.name])).toEqual([["wamid.A", "Asha"], ["wamid.B", "Tom"]]);
  });

  it("TC-WAA-05 ignores delivery updates, WhatsApp's own notices, other fields and junk", () => {
    const statuses = { entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: "1" }, statuses: [{ id: "wamid.X", status: "delivered" }] } }] }] };
    expect(parseInbound(statuses)).toEqual([]);
    expect(parseInbound(payload([{ ...FROM, type: "system", system: { body: "changed number" } }]))).toEqual([]);
    expect(parseInbound({ entry: [{ changes: [{ field: "account_update", value: {} }] }] })).toEqual([]);
    for (const junk of [null, 7, "x", {}, { entry: "x" }, { entry: [null] }]) expect(parseInbound(junk)).toEqual([]);
  });

  it("TC-WAA-04 an odd optional field does not lose the message, and an unreadable one is reported", () => {
    expect(one({ ...text, from: null })).toMatchObject({ userId: "IN.13491208655302741918", phone: null });
    expect(one({ ...text, from: "" })).toMatchObject({ phone: null });
    expect(one({ ...text, timestamp: 1749416383 })).toMatchObject({ sentAt: new Date("2025-06-08T20:59:43Z") });
    const unread: string[] = [];
    parseInbound(payload([{ type: "text", text: { body: "secret" } }, text]), (reason) => unread.push(reason));
    expect(unread).toHaveLength(1);
    expect(unread[0]).toContain("id");
    expect(unread[0]).not.toContain("secret");
  });

  it("TC-WAA-05 drops zero bytes, which Postgres cannot store and Meta would then resend for hours", () => {
    expect(one({ type: "text", text: { body: "hi\u0000 there" } }).text).toBe("hi there");
  });
});

describe("verifySignature", () => {
  // From RFC 4231, test case 2: a published HMAC-SHA256 value, not one computed by our own code.
  const body = "what do ya want for nothing?";
  const good = "sha256=5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843";
  it("TC-WAA-06 accepts only the app secret's signature", () => {
    expect(verifySignature(body, good, "Jefe")).toBe(true);
    expect(verifySignature(body + " ", good, "Jefe")).toBe(false);
    expect(verifySignature(body, good, "other")).toBe(false);
    expect(verifySignature(body, good.slice(7), "Jefe")).toBe(false);
    expect(verifySignature(body, null, "Jefe")).toBe(false);
    expect(verifySignature(body, good, undefined)).toBe(false);
    expect(verifySignature(body, good, "")).toBe(false);
  });
});
