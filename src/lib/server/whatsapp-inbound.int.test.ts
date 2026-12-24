import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setupTestDb } from "@/test/integration/harness";
import { PARTNER_1 } from "@/test/integration/factories";
import { GET, POST } from "@/app/api/webhooks/whatsapp/route";
import { runDailyJobs } from "./daily-jobs";

const t = setupTestDb();
const SECRET = "app-secret", NUMBER = "106540352242922";
const URL_ = "http://localhost:3000/api/webhooks/whatsapp";

beforeEach(() => {
  vi.stubEnv("WHATSAPP_APP_SECRET", SECRET);
  vi.stubEnv("WHATSAPP_WEBHOOK_VERIFY_TOKEN", "verify-me");
  vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", NUMBER);
});
afterEach(() => vi.unstubAllEnvs());

interface Msg { id?: string; user?: string; phone?: string | null; name?: string; body?: string; at?: Date }
const change = ({ id = "wamid.A", user = "IN.1", phone = "919876543210", name = "Asha", body = "Rooms for 26 Dec?", at = new Date("2026-12-20T10:00:00Z") }: Msg = {}, number = NUMBER) => ({
  field: "messages",
  value: {
    messaging_product: "whatsapp", metadata: { phone_number_id: number },
    contacts: [{ profile: { name }, user_id: user, ...(phone && { wa_id: phone }) }],
    messages: [{ id, from_user_id: user, ...(phone && { from: phone }), timestamp: String(at.getTime() / 1000), type: "text", text: { body } }],
  },
});
const sign = (raw: string, secret = SECRET) => `sha256=${crypto.createHmac("sha256", secret).update(raw).digest("hex")}`;
const postRaw = (raw: string, signature: string | null = sign(raw)) =>
  POST(new NextRequest(URL_, { method: "POST", body: raw, headers: signature ? { "x-hub-signature-256": signature } : {} }));
const post = (...changes: unknown[]) => postRaw(JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "1", changes }] }));
const chats = () => t.sql`select * from whatsapp_conversations order by created_at, user_id`;
const messages = () => t.sql`select * from whatsapp_messages order by sent_at, id`;

describe("receiving WhatsApp messages", () => {
  it("TC-WAA-10 saves a guest's message under the Partner that owns the number", async () => {
    expect((await post(change())).status).toBe(200);
    const [chat] = await chats();
    expect(chat).toMatchObject({
      partner_id: PARTNER_1, phone_number_id: NUMBER, user_id: "IN.1", guest_phone: "+919876543210", guest_name: "Asha",
      last_message_at: new Date("2026-12-20T10:00:00Z"),
    });
    const rows = await messages();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      partner_id: PARTNER_1, conversation_id: chat.id, provider_message_id: "wamid.A", kind: "text",
      body: "Rooms for 26 Dec?", sent_at: new Date("2026-12-20T10:00:00Z"),
    });
  });

  it("TC-WAA-11 the same message delivered again, even at the same moment, is saved once", async () => {
    const all = await Promise.all([post(change()), post(change()), post(change())]);
    expect(all.map((r) => r.status)).toEqual([200, 200, 200]);
    expect((await post(change())).status).toBe(200);
    expect(await messages()).toHaveLength(1);
    expect(await chats()).toHaveLength(1);
  });

  it("TC-WAA-12 a guest's messages share one chat; an older one arriving late does not move it back", async () => {
    await post(change({ id: "wamid.2", at: new Date("2026-12-20T11:00:00Z"), name: "Asha P" }));
    await post(change({ id: "wamid.1", at: new Date("2026-12-20T10:00:00Z"), name: "Asha" }), change({ id: "wamid.3", user: "IN.2" }));
    const rows = await chats();
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ user_id: "IN.1", guest_name: "Asha P", last_message_at: new Date("2026-12-20T11:00:00Z") });
    expect(await messages()).toHaveLength(3);
  });

  it("TC-WAA-13 a phone number Meta stops sending is kept from before, and one is not needed", async () => {
    await post(change({ id: "wamid.1" }));
    await post(change({ id: "wamid.2", phone: null, at: new Date("2026-12-21T10:00:00Z") }), change({ id: "wamid.3", user: "IN.2", phone: null }));
    expect((await chats()).map((c) => [c.user_id, c.guest_phone])).toEqual([["IN.1", "+919876543210"], ["IN.2", null]]);
  });

  it("TC-WAA-14 a message for a number that is not ours is accepted but not saved", async () => {
    expect((await post(change({}, "999"))).status).toBe(200);
    expect(await messages()).toHaveLength(0);
  });

  it("TC-WAA-21 a host without the number's id answers 500, so Meta keeps the message until setup is fixed", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", "");
    expect((await post(change())).status).toBe(500);
    quiet.mockRestore();
    vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", NUMBER);
    expect((await post(change())).status).toBe(200);
    expect(await messages()).toHaveLength(1);
  });

  it("TC-WAA-15 a missing or wrong signature, or no app secret on the host, is refused and nothing is saved", async () => {
    const raw = JSON.stringify({ entry: [{ changes: [change()] }] });
    expect((await postRaw(raw, null)).status).toBe(400);
    expect((await postRaw(raw, sign(raw, "wrong"))).status).toBe(400);
    vi.stubEnv("WHATSAPP_APP_SECRET", "");
    expect((await postRaw(raw, sign(raw, ""))).status).toBe(400);
    expect(await messages()).toHaveLength(0);
  });

  it("TC-WAA-16 signed content that is not a message is accepted, so Meta does not resend it", async () => {
    expect((await postRaw("not json")).status).toBe(200);
    expect((await postRaw("{}")).status).toBe(200);
  });

  it("TC-WAA-17 a failed save answers 500, so Meta sends the message again", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    await t.sql`alter table whatsapp_messages rename to whatsapp_messages_off`;
    try {
      expect((await post(change())).status).toBe(500);
      expect(JSON.stringify(quiet.mock.calls)).not.toContain("Rooms for 26 Dec?");
    } finally {
      await t.sql`alter table whatsapp_messages_off rename to whatsapp_messages`;
      quiet.mockRestore();
    }
    expect(await chats()).toHaveLength(0); // nothing half-saved
    expect((await post(change())).status).toBe(200);
    expect(await messages()).toHaveLength(1);
  });
});

describe("connecting the webhook in Meta's dashboard", () => {
  const verify = (qs: string) => GET(new NextRequest(`${URL_}?${qs}`));
  it("TC-WAA-18 echoes the challenge only for our verify token", async () => {
    const ok = await verify("hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=1158201444");
    expect(ok.status).toBe(200);
    expect(await ok.text()).toBe("1158201444");
    expect((await verify("hub.mode=subscribe&hub.verify_token=nope&hub.challenge=1")).status).toBe(403);
    vi.stubEnv("WHATSAPP_WEBHOOK_VERIFY_TOKEN", "");
    expect((await verify("hub.mode=subscribe&hub.verify_token=&hub.challenge=1")).status).toBe(403);
  });
});

describe("keeping chats", () => {
  it("TC-WAA-19 the daily job deletes a chat 90 days after the guest's last message, and no sooner", async () => {
    const daysAgo = (n: number) => new Date(Math.floor(Date.now() / 1000) * 1000 - n * 86_400_000);
    await post(
      change({ id: "wamid.old", user: "IN.old", at: daysAgo(91) }),
      change({ id: "wamid.first", user: "IN.back", at: daysAgo(200) }),
      change({ id: "wamid.back", user: "IN.back", at: daysAgo(89) }),
    );
    expect((await runDailyJobs()).chatsDeleted).toBe(1);
    expect((await chats()).map((c) => c.user_id)).toEqual(["IN.back"]);
    expect((await messages()).map((m) => m.provider_message_id)).toEqual(["wamid.first", "wamid.back"]);
  });
});
