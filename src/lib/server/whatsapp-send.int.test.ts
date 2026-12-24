import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setupTestDb } from "@/test/integration/harness";
import { PARTNER_1, setSetting } from "@/test/integration/factories";
import { POST } from "@/app/api/webhooks/whatsapp/route";
import { NotSentError, type WhatsappSender } from "@/lib/whatsapp/cloud-api";
import { withPartner } from "./db";
import { runDailyJobs } from "./daily-jobs";
import { getWhatsappAllowance, sendWhatsappMessage, type WhatsappSend } from "./whatsapp-send";

const t = setupTestDb();
const SECRET = "app-secret", NUMBER = "106540352242922";
const DAY = 86_400_000;

/** Stands in for Meta: remembers what it was asked to send. */
function fakeMeta() {
  const sent: { reference: string; messageId: string; text: string }[] = [];
  let fail: Error | null = null;
  const sender: WhatsappSender = {
    async send({ text, reference }) {
      if (fail) throw fail;
      const messageId = `wamid.${sent.length + 1}`;
      sent.push({ reference, messageId, text });
      return { messageId };
    },
  };
  return { sender, sent, failWith: (e: Error | null) => { fail = e; } };
}
let meta: ReturnType<typeof fakeMeta>;
let n = 0;
const send = (over: Partial<WhatsappSend> = {}) =>
  sendWhatsappMessage({ to: { phone: "+919876543210" }, text: "Yes, two rooms are free.", kind: "reply", forPlatform: false, key: `k${++n}`, ...over }, meta.sender);

const status = (s: string, m: { messageId: string; reference?: string }, at = new Date(), number = NUMBER) => {
  const raw = JSON.stringify({ entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: number },
    statuses: [{ id: m.messageId, status: s, timestamp: String(Math.floor(at.getTime() / 1000)), biz_opaque_callback_data: m.reference }] } }] }] });
  const signature = `sha256=${crypto.createHmac("sha256", SECRET).update(raw).digest("hex")}`;
  return POST(new NextRequest("http://localhost:3000/api/webhooks/whatsapp", { method: "POST", body: raw, headers: { "x-hub-signature-256": signature } }));
};
/** Messages already counted this month. */
const alreadyDelivered = (count: number, { platform = false, at = new Date() } = {}) => t.sql`
  insert into whatsapp_sends (partner_id, phone_number_id, kind, for_platform, delivered_at, created_at)
  select ${PARTNER_1}, ${NUMBER}, 'reply', ${platform}, ${at}, ${at} from generate_series(1, ${count})`;
const reminders = () => t.sql`select channel, status, body, dedupe_key from notifications where event = 'whatsapp.allowance' order by created_at`;

beforeEach(() => {
  meta = fakeMeta();
  vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "test-token");
  vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", NUMBER);
  vi.stubEnv("WHATSAPP_APP_SECRET", SECRET);
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("sending within the allowance", () => {
  it("TC-WAA-40 a sent message counts at once, stays counted when delivered, and is given back when Meta says it failed", async () => {
    expect(await send()).toEqual({ status: "sent", messageId: "wamid.1" });
    expect(await getWhatsappAllowance()).toMatchObject({ used: 1, limit: 1000 });
    expect((await status("delivered", meta.sent[0])).status).toBe(200);
    await status("read", meta.sent[0]);
    expect((await getWhatsappAllowance()).used).toBe(1);

    await send();
    await status("failed", meta.sent[1]);
    expect((await getWhatsappAllowance()).used).toBe(1);
  });

  it("TC-WAA-41 twenty simultaneous sends with five left send exactly five", async () => {
    await alreadyDelivered(995);
    const all = await Promise.all(Array.from({ length: 20 }, () => send({ kind: "handover" })));
    expect(all.filter((r) => r.status === "sent")).toHaveLength(5);
    expect(all.filter((r) => r.status === "refused" && r.reason === "limit_reached")).toHaveLength(15);
    expect(meta.sent).toHaveLength(5);
    expect((await getWhatsappAllowance()).used).toBe(1000);
  });

  it("TC-WAA-42 the same key sends once, even at the same moment; after a refusal by Meta it may be tried again", async () => {
    const all = await Promise.all([send({ key: "same" }), send({ key: "same" }), send({ key: "same" })]);
    expect(all.map((r) => r.status).sort()).toEqual(["duplicate", "duplicate", "sent"]);
    expect(meta.sent).toHaveLength(1);

    meta.failWith(new NotSentError("HTTP 400"));
    expect(await send({ key: "again" })).toEqual({ status: "failed", error: "HTTP 400" });
    expect((await getWhatsappAllowance()).used).toBe(1); // given back
    meta.failWith(null);
    expect((await send({ key: "again" })).status).toBe("sent");
  });

  it("TC-WAA-43 no answer from Meta keeps the message counted and does not send it twice", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    meta.failWith(new Error("timeout"));
    expect(await send({ key: "slow" })).toEqual({ status: "unknown", error: "timeout" });
    expect((await getWhatsappAllowance()).used).toBe(1);
    meta.failWith(null);
    expect(await send({ key: "slow" })).toEqual({ status: "duplicate" });
    // Meta did send it after all: its update finds the message by our own reference.
    const [row] = await t.sql`select id from whatsapp_sends`;
    await status("delivered", { messageId: "wamid.late", reference: row.id });
    expect((await getWhatsappAllowance()).used).toBe(1);
  });

  it("TC-WAA-44 Platform chats stop at 300 while Golden Tide can still answer", async () => {
    await alreadyDelivered(300, { platform: true });
    expect(await send({ forPlatform: true })).toEqual({ status: "refused", reason: "platform_share_used" });
    expect((await send()).status).toBe("sent");
  });

  it("TC-WAA-45 last month's deliveries do not count; a message still on its way does, for as long as Meta may deliver it", async () => {
    await alreadyDelivered(1000, { at: new Date(Date.now() - 32 * DAY) });
    await t.sql`insert into whatsapp_sends (partner_id, phone_number_id, kind, for_platform, created_at)
      values (${PARTNER_1}, ${NUMBER}, 'reply', false, ${new Date(Date.now() - 29 * DAY)}), (${PARTNER_1}, ${NUMBER}, 'reply', false, ${new Date(Date.now() - 32 * DAY)})`;
    expect((await getWhatsappAllowance()).used).toBe(1);
  });

  it("TC-WAA-46 a message delivered on our number but not sent by the app is counted once; other numbers are not", async () => {
    await Promise.all([1, 2, 3].map(() => status("delivered", { messageId: "wamid.manager" })));
    await status("read", { messageId: "wamid.manager" });
    await status("delivered", { messageId: "wamid.other" }, new Date(), "999");
    expect((await getWhatsappAllowance()).used).toBe(1);
  });

  it("TC-WAA-47 a delivery reported after a failure counts, and a late failure does not undo a delivery", async () => {
    await send({ key: "x" });
    await status("failed", meta.sent[0]);
    await send({ key: "x" }); // tried again
    expect((await status("delivered", meta.sent[0])).status).toBe(200);
    await status("delivered", meta.sent[1]);
    await status("failed", meta.sent[1]);
    expect((await getWhatsappAllowance()).used).toBe(2);
  });

  it("TC-WAA-48 without the token or the number's id nothing is sent or counted; inside an open transaction it is an error", async () => {
    vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "");
    expect(await send()).toEqual({ status: "refused", reason: "not_configured" });
    vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "test-token");
    vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", "");
    expect(await send()).toEqual({ status: "refused", reason: "not_configured" });
    vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", NUMBER);
    await expect(withPartner(PARTNER_1, () => send())).rejects.toThrow(/transaction/);
    expect(await t.sql`select 1 from whatsapp_sends`).toHaveLength(0);
  });
});

describe("reminders", () => {
  beforeEach(async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "test-bot");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ result: { message_id: 1 } }))));
    await setSetting(t.sql, "notifications", { recipients: { operator: { telegram: ["-1001"] } } });
  });
  afterEach(() => vi.unstubAllGlobals());
  const telegram = async () => (await reminders()).filter((r) => r.channel === "telegram");

  it("TC-WAA-49 the owner hears once at 950 and once at 1,000, not on every message", async () => {
    await alreadyDelivered(948);
    await send();
    expect(await telegram()).toHaveLength(0);
    await Promise.all([1, 2, 3].map(() => send({ kind: "handover" }))); // 950 to 952
    expect(await telegram()).toHaveLength(1);
    expect((await telegram())[0]).toMatchObject({ status: "sent", body: expect.stringContaining("of 1000") });
    expect(await send()).toEqual({ status: "refused", reason: "handover_only" });

    await setSetting(t.sql, "whatsapp", { monthlyLimit: 953 });
    await send({ kind: "handover" });
    expect(await send({ kind: "handover" })).toEqual({ status: "refused", reason: "limit_reached" });
    expect(await telegram()).toHaveLength(2);
  });

  it("TC-WAA-53 a reminder belongs to the month its message was counted in, even when Meta answers after midnight", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-31T18:29:58Z") }); // 23:59:58 in India
    try {
      await alreadyDelivered(949);
      const slow: WhatsappSender = { send: async (m) => { vi.setSystemTime(new Date("2027-01-31T18:30:03Z")); return meta.sender.send(m); } };
      await sendWhatsappMessage({ to: { phone: "+919876543210" }, text: "Hi", kind: "reply", forPlatform: false, key: "midnight" }, slow);
      expect((await telegram()).map((r) => r.dedupe_key)).toEqual([expect.stringContaining(":2027-01:low:")]);
    } finally { vi.useRealTimers(); }
  });

  it("TC-WAA-50 the reminder also goes by email, to the property's address unless another is set", async () => {
    vi.stubEnv("EMAIL_PROVIDER", "resend"); vi.stubEnv("EMAIL_FROM", "a@example.com"); vi.stubEnv("RESEND_API_KEY", "test-key");
    await setSetting(t.sql, "property", { email: "owner@example.com" });
    await alreadyDelivered(949);
    await send();
    expect(await t.sql`select recipient, status from notifications where channel = 'email'`).toMatchObject([{ recipient: "owner@example.com", status: "sent" }]);
  });
});

describe("keeping send records", () => {
  it("TC-WAA-51 the daily job deletes them after 90 days", async () => {
    await alreadyDelivered(1, { at: new Date(Date.now() - 91 * DAY) });
    await alreadyDelivered(1, { at: new Date(Date.now() - 89 * DAY) });
    await runDailyJobs();
    expect(await t.sql`select 1 from whatsapp_sends`).toHaveLength(1);
  });
});
