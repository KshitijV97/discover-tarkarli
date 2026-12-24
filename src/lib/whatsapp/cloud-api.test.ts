import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { metaSender, NotSentError } from "./cloud-api";

const calls: { url: string; body: Record<string, unknown>; auth: string }[] = [];
const answer = (status: number, body: unknown) =>
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: { body: string; headers: Record<string, string> }) => {
    calls.push({ url, body: JSON.parse(init.body), auth: init.headers.Authorization });
    return new Response(JSON.stringify(body), { status });
  }));

beforeEach(() => {
  calls.length = 0;
  vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "test-token");
  vi.stubEnv("WHATSAPP_API_VERSION", "");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

const msg = { phoneNumberId: "106", to: { phone: "+919876543210" }, text: "Hello", reference: "ref-1" };

describe("the allowance cannot be bypassed", () => {
  it("TC-WAA-38 only whatsapp-send.ts uses the Cloud API", () => {
    const files = fs.readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));
    const users = files.filter((f) => /graph\.facebook\.com|whatsapp\/cloud-api|\.\/cloud-api/.test(fs.readFileSync(path.join("src", f), "utf8")));
    expect(users.sort()).toEqual(["lib/server/whatsapp-send.ts", "lib/whatsapp/cloud-api.ts"]);
  });
});

describe("sending through Meta's Cloud API", () => {
  it("TC-WAA-35 sends plain text to a phone number, or to Meta's guest id when there is no number", async () => {
    answer(200, { messages: [{ id: "wamid.X" }] });
    expect(await metaSender.send(msg)).toEqual({ messageId: "wamid.X" });
    await metaSender.send({ ...msg, to: { userId: "IN.1349" } });
    expect(calls[0]).toMatchObject({ url: "https://graph.facebook.com/v27.0/106/messages", auth: "Bearer test-token",
      body: { messaging_product: "whatsapp", type: "text", to: "919876543210", text: { body: "Hello" }, biz_opaque_callback_data: "ref-1" } });
    expect(calls[1].body).toMatchObject({ recipient: "IN.1349" });
    expect(calls[1].body).not.toHaveProperty("to");
  });

  it("TC-WAA-36 tells a message Meta refused from one that may still have gone out", async () => {
    answer(400, { error: { code: 131047, message: "Re-engagement message" } });
    await expect(metaSender.send(msg)).rejects.toBeInstanceOf(NotSentError);
    for (const status of [408, 500, 503]) {
      answer(status, {});
      await expect(metaSender.send(msg)).rejects.not.toBeInstanceOf(NotSentError);
    }
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("socket closed"); }));
    await expect(metaSender.send(msg)).rejects.not.toBeInstanceOf(NotSentError);
  });
});
