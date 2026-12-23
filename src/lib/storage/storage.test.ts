import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { storage } from "./index";

describe("photo storage", () => {
  beforeEach(() => { vi.stubEnv("SUPABASE_URL", "https://x.supabase.co/rest/v1/"); vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "sb_secret_test"); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("TC-MEDIA-03 is off until both settings are present", () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    expect(storage()).toBeNull();
  });

  it("TC-MEDIA-03 uploads, names the public address, and deletes", async () => {
    const fetch = vi.fn().mockImplementation(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    const s = storage()!;
    await s.put("partners/p/a.webp", Buffer.from("x"), "image/webp");
    expect(fetch.mock.calls[0][0]).toBe("https://x.supabase.co/storage/v1/object/site-photos/partners/p/a.webp");
    expect(fetch.mock.calls[0][1]).toMatchObject({ method: "POST", headers: { apikey: "sb_secret_test", "content-type": "image/webp" } });
    expect(s.publicUrl("partners/p/a.webp")).toBe("https://x.supabase.co/storage/v1/object/public/site-photos/partners/p/a.webp");
    await s.remove(["partners/p/a.webp"]);
    expect(fetch.mock.calls[1][0]).toBe("https://x.supabase.co/storage/v1/object/site-photos");
    expect(fetch.mock.calls[1][1]).toMatchObject({ method: "DELETE", body: JSON.stringify({ prefixes: ["partners/p/a.webp"] }) });
  });

  it("TC-MEDIA-03 a refused upload is an error that never carries the key", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("no", { status: 403 })));
    const err = await storage()!.put("a", Buffer.from("x"), "image/webp").catch((e) => e);
    expect(err.message).toMatch(/403/);
    expect(err.message).not.toContain("sb_secret_test");
  });
});
