import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { emailEnabled, sendEmail } from "./index";

const msg = { to: "a@b.co", subject: "S", text: "secret-link" };
describe("sendEmail", () => {
  beforeEach(() => {
    vi.stubEnv("EMAIL_PROVIDER", "resend"); vi.stubEnv("EMAIL_FROM", "DT <hello@dt.test>"); vi.stubEnv("RESEND_API_KEY", "k-test");
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("TC-STF-58 is off, and calls nobody, until every setting is present", async () => {
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    vi.stubEnv("EMAIL_FROM", "");
    expect(emailEnabled()).toBe(false);
    expect(await sendEmail(msg)).toBe("off");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("TC-STF-58 sends through the provider", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('{"id":"1"}', { status: 200 })); vi.stubGlobal("fetch", fetch);
    expect(await sendEmail(msg)).toBe("sent");
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ from: "DT <hello@dt.test>", to: ["a@b.co"], subject: "S", text: "secret-link" });
  });
  it("TC-STF-58 reports a failure without throwing or logging the link", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("bad", { status: 422 })));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await sendEmail(msg)).toBe("failed");
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret-link");
  });
});
