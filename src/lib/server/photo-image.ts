import "server-only";
import sharp from "sharp";
import { MEDIA_WIDTHS } from "@/lib/images";

/** A problem to show the person uploading. */
export class PhotoError extends Error {}

const DEFAULT_WIDTH = 1600;
const QUALITY = 78;
const MIN_LONG_SIDE = 800;
const MAX_PIXELS = 60_000_000; // stops a small file that unpacks into a huge picture

/** Judged by the first bytes, not the name or type the browser claims, and before the image library sees it. */
function isPhoto(b: Buffer): boolean {
  const jpeg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const png = b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const webp = b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP";
  return jpeg || png || webp;
}

/**
 * Turns an upload into the files the site serves (same names as scripts/site-photos.mjs): `<name>.webp`
 * plus `<name>-<w>.webp` per width. Upright, never enlarged, and with all metadata (GPS too) removed.
 */
export async function renderPhoto(input: Buffer): Promise<{ suffix: string; data: Buffer }[]> {
  if (!isPhoto(input)) throw new PhotoError("Choose a JPEG, PNG or WebP photo.");
  let decoded;
  try {
    const meta = await sharp(input, { limitInputPixels: MAX_PIXELS }).metadata();
    if (Math.max(meta.width ?? 0, meta.height ?? 0) < MIN_LONG_SIDE) throw new PhotoError("This photo is too small to look good. Choose one at least 800 pixels wide.");
    decoded = await sharp(input, { limitInputPixels: MAX_PIXELS }).rotate()
      .resize({ width: Math.max(...MEDIA_WIDTHS), withoutEnlargement: true }).raw().toBuffer({ resolveWithObject: true });
  } catch (err) {
    if (err instanceof PhotoError) throw err;
    throw new PhotoError("This photo could not be read. Try another one.");
  }
  const { data: pixels, info } = decoded;
  const raw = { width: info.width, height: info.height, channels: info.channels };
  return Promise.all([DEFAULT_WIDTH, ...MEDIA_WIDTHS].map(async (w) => ({
    suffix: w === DEFAULT_WIDTH ? "" : `-${w}`,
    data: await sharp(pixels, { raw }).resize({ width: w, withoutEnlargement: true }).webp({ quality: QUALITY }).toBuffer(),
  })));
}
