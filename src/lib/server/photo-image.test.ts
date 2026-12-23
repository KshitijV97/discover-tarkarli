import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { PhotoError, renderPhoto } from "./photo-image";

const picture = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: "#3388aa" } });

describe("renderPhoto", () => {
  it("TC-MEDIA-01 a sideways phone photo with GPS comes out upright, at every width, with no metadata", async () => {
    const jpeg = await picture(3000, 2000).withExif({ IFD0: { Make: "Phone" }, IFD3: { GPSLatitude: "16/1 2/1 0/1" } }).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    expect((await sharp(jpeg).metadata()).exif).toBeDefined();
    const files = await renderPhoto(jpeg);
    expect(files.map((f) => f.suffix)).toEqual(["", "-800", "-1200", "-1800", "-2400"]);
    for (const f of files) {
      const m = await sharp(f.data).metadata();
      expect([m.format, m.exif, m.orientation, m.height! > m.width!]).toEqual(["webp", undefined, undefined, true]);
    }
    expect((await sharp(files[1].data).metadata()).width).toBe(800);
    expect((await sharp(files[4].data).metadata()).width).toBe(2000); // never enlarged
  });

  it("TC-MEDIA-02 refuses what is not a photo, a drawing file, and a tiny picture", async () => {
    await expect(renderPhoto(Buffer.from("hello"))).rejects.toThrow(PhotoError);
    await expect(renderPhoto(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900"/>'))).rejects.toThrow(/JPEG, PNG or WebP/);
    await expect(renderPhoto(await picture(300, 200).png().toBuffer())).rejects.toThrow(/too small/);
  });
});
