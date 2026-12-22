import { afterEach, describe, expect, it, vi } from "vitest";
import { copyPhotos } from "../../scripts/lib/copy-photos.mjs";

/** Two in-memory Supabase projects behind `fetch`. */
function fake(broken = "") {
  const stores: Record<string, Map<string, string>> = { "https://old.test": new Map(), "https://new.test": new Map() };
  const buckets = new Set(["https://old.test"]);
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const { origin, pathname } = new URL(url);
    const files = stores[origin]; const p = pathname.replace("/storage/v1/", "");
    if (init.method && origin === "https://old.test" && !p.startsWith("object/list")) throw new Error("wrote to the old project");
    if (p === "bucket/site-photos") return new Response("{}", { status: buckets.has(origin) ? 200 : 400 });
    if (p === "bucket") { buckets.add(origin); return new Response("{}"); }
    if (p === "object/list/site-photos") {
      const { prefix, limit, offset } = JSON.parse(String(init.body));
      const names = new Map<string, string | null>();
      for (const k of files.keys()) if (!prefix || k.startsWith(`${prefix}/`)) { const [head, ...rest] = k.slice(prefix ? prefix.length + 1 : 0).split("/"); names.set(head, rest.length ? null : "id"); }
      return Response.json([...names].sort().slice(offset, offset + limit).map(([name, id]) => ({ name, id })));
    }
    if (p.startsWith("object/public/")) return new Response(files.get(p.replace("object/public/site-photos/", "")), { headers: { "content-type": "image/webp" } });
    const path = p.replace("object/site-photos/", "");
    if (path !== broken) files.set(path, String(init.body));
    return new Response("{}");
  });
  return stores;
}
const from = { url: "https://old.test/rest/v1/", key: "sb_secret_a" }, to = { url: "https://new.test", key: "sb_secret_b" };
afterEach(() => vi.unstubAllGlobals());

describe("copyPhotos", () => {
  it("TC-OPS-13 copies every file in every folder, past the first page, and never writes to the old project", async () => {
    const s = fake();
    for (let i = 0; i < 130; i++) s["https://old.test"].set(`site/p${String(i).padStart(3, "0")}.webp`, `bytes${i}`);
    s["https://old.test"].set("partners/x/y.webp", "deep");
    expect(await copyPhotos(from, to)).toBe(131);
    expect([...s["https://new.test"]].sort()).toEqual([...s["https://old.test"]].sort());
  });
  it("TC-OPS-13 reports a file that did not arrive", async () => {
    const s = fake("site/a.webp");
    s["https://old.test"].set("site/a.webp", "x");
    await expect(copyPhotos(from, to)).rejects.toThrow(/missing.*site\/a\.webp/);
  });
});
