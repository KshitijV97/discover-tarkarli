/** Rules for a listing's photos, shared by the screen and the server. */
export const MAX_PHOTOS = 12;
export type PhotoMove = "cover" | "earlier" | "later";

/** The new order, or null if the photo is not in the list. Moving past either end changes nothing. */
export function movePhoto(photos: string[], url: string, to: PhotoMove): string[] | null {
  const from = photos.indexOf(url);
  if (from < 0) return null;
  const target = to === "cover" ? 0 : Math.min(photos.length - 1, Math.max(0, from + (to === "earlier" ? -1 : 1)));
  const next = photos.filter((_, i) => i !== from);
  next.splice(target, 0, url);
  return next;
}
