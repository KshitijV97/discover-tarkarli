import { afterEach, describe, expect, it, vi } from "vitest";

const BASE = "https://example.supabase.co/storage/v1/object/public/site-photos/site";

async function load(base?: string) {
  vi.resetModules();
  if (base === undefined) vi.stubEnv("NEXT_PUBLIC_MEDIA_BASE_URL", "");
  else vi.stubEnv("NEXT_PUBLIC_MEDIA_BASE_URL", base);
  return import("./images");
}

afterEach(() => vi.unstubAllEnvs());

describe("images", () => {
  it("[smoke] photo() builds a URL under the media base", async () => {
    const { photo } = await load(`${BASE}/`);
    expect(photo("golden-hour-1")).toBe(`${BASE}/golden-hour-1.webp`);
  });

  it("img() picks the smallest stored width that covers the request", async () => {
    const { img, photo } = await load(BASE);
    const src = photo("golden-hour-1");
    expect(img(src, 700)).toBe(`${BASE}/golden-hour-1-800.webp`);
    expect(img(src, 1000)).toBe(`${BASE}/golden-hour-1-1200.webp`);
    expect(img(src, 1800)).toBe(`${BASE}/golden-hour-1-1800.webp`);
    expect(img(src, 3000)).toBe(`${BASE}/golden-hour-1-2400.webp`);
  });

  it("srcSet() lists the stored widths for our photos", async () => {
    const { srcSet, photo } = await load(BASE);
    expect(srcSet(photo("beach-1"), [640, 1080])).toBe(
      `${BASE}/beach-1-800.webp 800w, ${BASE}/beach-1-1200.webp 1200w, ${BASE}/beach-1-1800.webp 1800w, ${BASE}/beach-1-2400.webp 2400w`,
    );
  });

  it("passes already-sized and foreign URLs through unchanged", async () => {
    const { img, srcSet } = await load(BASE);
    expect(img(`${BASE}/beach-1-800.webp`, 1800)).toBe(`${BASE}/beach-1-800.webp`);
    expect(img("https://cdn.example.com/room.jpg", 800)).toBe("https://cdn.example.com/room.jpg");
    expect(srcSet("https://cdn.example.com/room.jpg")).toBeUndefined();
  });

  it("still resizes Unsplash placeholders", async () => {
    const { img, unsplash } = await load(BASE);
    const url = new URL(img(unsplash("123"), 640));
    expect(url.searchParams.get("w")).toBe("640");
  });
});
