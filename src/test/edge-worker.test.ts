import { afterEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error plain JavaScript, runs on Cloudflare
import worker from "../../infra/edge/worker.mjs";

const env = { ORIGIN: "https://site-abc.a.run.app" };
const forward = (res = new Response("ok")) => { const f = vi.fn().mockResolvedValue(res); vi.stubGlobal("fetch", f); return f; };
afterEach(() => vi.unstubAllGlobals());

describe("edge forwarder", () => {
  it("TC-OPS-14 forwards the path, body and cookies, and names the real host and visitor", async () => {
    const f = forward();
    const req = new Request("https://discovertarkarli.com/api/bookings?x=1", { method: "POST", body: "{}", headers: { cookie: "a=b", "x-forwarded-for": "6.6.6.6", "cf-connecting-ip": "203.0.113.9" } });
    expect(await (await worker.fetch(req, env)).text()).toBe("ok");
    const sent: Request = f.mock.calls[0][0];
    expect([sent.url, sent.method, await sent.text(), sent.redirect]).toEqual(["https://site-abc.a.run.app/api/bookings?x=1", "POST", "{}", "manual"]);
    expect(["cookie", "x-forwarded-host", "x-forwarded-for"].map((h) => sent.headers.get(h))).toEqual(["a=b", "discovertarkarli.com", "203.0.113.9"]);
  });
  it("TC-OPS-14 a redirect stays on the public address; other sites are left alone", async () => {
    forward(new Response(null, { status: 307, headers: { location: "https://site-abc.a.run.app/signin?next=%2Fadmin" } }));
    expect((await worker.fetch(new Request("https://discovertarkarli.com/admin"), env)).headers.get("location")).toBe("https://discovertarkarli.com/signin?next=%2Fadmin");
    forward(new Response(null, { status: 302, headers: { location: "https://wa.me/91" } }));
    expect((await worker.fetch(new Request("https://discovertarkarli.com/go/wa/x"), env)).headers.get("location")).toBe("https://wa.me/91");
  });
  it("TC-OPS-14 www goes to the bare domain without reaching the site", async () => {
    const f = forward();
    const res = await worker.fetch(new Request("https://www.discovertarkarli.com/book?a=1"), env);
    expect([res.status, res.headers.get("location")]).toEqual([308, "https://discovertarkarli.com/book?a=1"]);
    expect(f).not.toHaveBeenCalled();
  });
});
