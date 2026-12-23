/**
 * Image URL helpers. No next/image optimisation dependency, so it works on any host.
 *
 * - Unsplash URLs get on-the-fly resizing params.
 * - Our own photos (`photo(slug)`) live in object storage as pre-sized WebP
 *   files, `<slug>-<w>.webp` for each width in MEDIA_WIDTHS (made by
 *   `npm run photos:upload`). `img()` picks the smallest file at least `w` wide.
 * - Photos uploaded by Partners (`…/partners/<partner>/<photo>.webp`) are stored
 *   the same way, whatever host they are on.
 * - Any other host (room photos in Supabase Storage, S3, R2, /public) is passed
 *   through unchanged.
 */
const UNSPLASH = "https://images.unsplash.com/";

/** Widths produced by scripts/site-photos.mjs. Keep the two in sync. */
export const MEDIA_WIDTHS = [800, 1200, 1800, 2400] as const;

/** Public folder holding the site photos. Override per environment to move hosts. */
const DEFAULT_MEDIA_BASE = "https://jyjddmxrlxknyaopdvdg.supabase.co/storage/v1/object/public/site-photos/site";
export const MEDIA_BASE = (process.env.NEXT_PUBLIC_MEDIA_BASE_URL || DEFAULT_MEDIA_BASE).replace(/\/$/, "");

/** URL of one of our own site photos, by slug. */
export const photo = (slug: string) => `${MEDIA_BASE}/${slug}.webp`;

const UPLOADED = /\/partners\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/;

function isMedia(src: string): boolean {
  if (UPLOADED.test(src)) return true;
  if (MEDIA_BASE === "" || !src.startsWith(`${MEDIA_BASE}/`) || !src.endsWith(".webp")) return false;
  // Already a sized file? Then pass it through as is.
  return !MEDIA_WIDTHS.some((w) => src.endsWith(`-${w}.webp`));
}

function mediaAt(src: string, w: number): string {
  const width = MEDIA_WIDTHS.find((m) => m >= w) ?? MEDIA_WIDTHS[MEDIA_WIDTHS.length - 1];
  return src.replace(/\.webp$/, `-${width}.webp`);
}

export function img(src: string, w = 1200, q = 75): string {
  if (isMedia(src)) return mediaAt(src, w);
  if (!src.startsWith(UNSPLASH)) return src;
  const u = new URL(src);
  u.searchParams.set("w", String(w));
  u.searchParams.set("q", String(q));
  u.searchParams.set("auto", "format");
  u.searchParams.set("fit", "crop");
  return u.toString();
}

export function srcSet(src: string, widths = [480, 800, 1200, 1800]): string | undefined {
  // Our photos only exist at fixed widths, so ignore the requested ones.
  if (isMedia(src)) return MEDIA_WIDTHS.map((w) => `${mediaAt(src, w)} ${w}w`).join(", ");
  if (!src.startsWith(UNSPLASH)) return undefined;
  return widths.map((w) => `${img(src, w)} ${w}w`).join(", ");
}

/** Shorthand for an Unsplash photo id. */
export const unsplash = (id: string) => `${UNSPLASH}photo-${id}`;
