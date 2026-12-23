import "server-only";
import { randomUUID } from "node:crypto";
import type { TransactionSql } from "postgres";
import { MEDIA_WIDTHS } from "@/lib/images";
import { MAX_PHOTOS, movePhoto, type PhotoMove } from "@/lib/listing-photos";
import type { PartnerType } from "@/lib/listings";
import type { StorageProvider } from "@/lib/storage";
import { writeAudit } from "./audit-repo";
import { db } from "./db";
import { PhotoError, renderPhoto } from "./photo-image";

/**
 * A Partner's photos on its own listing (ADR 034). Callers check that the person owns the Partner.
 * `listings.updated_at` is left alone on purpose: it is the version the text editor saves against,
 * and photos never clash with text.
 */

export interface ListingPhotos { partnerId: string; partnerSlug: string; partnerType: PartnerType; title: string; live: boolean; photos: string[] }

export async function getListingPhotos(slug: string): Promise<ListingPhotos | null> {
  const [r] = await db()<ListingPhotos[]>`
    select l.partner_id as "partnerId", p.slug as "partnerSlug", l.partner_type as "partnerType", l.title, l.photos,
           (l.status = 'published' and p.status = 'active') as live
    from listings l join partners p on p.id = l.partner_id
    where p.slug = ${slug} order by l.sort_order, l.title limit 1`;
  return r ?? null;
}

/** Locks the listing, so changes made at the same moment apply one after the other. */
async function changePhotos(partnerId: string, actorEmail: string, action: string, detail: Record<string, string>, change: (photos: string[]) => string[]): Promise<string[]> {
  return db().begin(async (tx: TransactionSql) => {
    const [r] = await tx<{ id: string; photos: string[] }[]>`
      select id, photos from listings where partner_id = ${partnerId} order by sort_order, title limit 1 for update`;
    if (!r) throw new PhotoError("This listing no longer exists.");
    const next = change(r.photos);
    if (next.join("\n") === r.photos.join("\n")) return next;
    await tx`update listings set photos = ${next} where id = ${r.id}`;
    await writeAudit({ partnerId, actorEmail, action, entity: "listing", entityId: r.id, detail }, tx);
    return next;
  });
}

const full = () => new PhotoError(`A listing can have ${MAX_PHOTOS} photos. Remove one first.`);
const gone = () => new PhotoError("That photo is no longer on your listing. Reload the page.");

export async function addListingPhoto(store: StorageProvider, partnerId: string, file: Buffer, actorEmail: string): Promise<string[]> {
  const [r] = await db()<{ n: number }[]>`select cardinality(photos) as n from listings where partner_id = ${partnerId} order by sort_order, title limit 1`;
  if (r && r.n >= MAX_PHOTOS) throw full(); // checked again under the lock; this one saves the work
  const files = await renderPhoto(file);
  const name = `partners/${partnerId}/${randomUUID()}`;
  const url = store.publicUrl(`${name}.webp`);
  const undo = () => store.remove(files.map((f) => `${name}${f.suffix}.webp`)).catch((err) => console.error("photo cleanup failed", name, err));

  // Wait for every upload to settle before undoing, or a late one would survive the clean-up.
  const puts = await Promise.allSettled(files.map((f) => store.put(`${name}${f.suffix}.webp`, f.data, "image/webp")));
  const failed = puts.find((p): p is PromiseRejectedResult => p.status === "rejected");
  if (failed) {
    console.error("photo upload failed", failed.reason);
    await undo();
    throw new PhotoError("The photo could not be saved. Please try again.");
  }
  try {
    return await changePhotos(partnerId, actorEmail, "listing.photo.add", { url }, (photos) => {
      if (photos.length >= MAX_PHOTOS) throw full();
      return [...photos, url];
    });
  } catch (err) {
    await undo();
    throw err;
  }
}

export async function moveListingPhoto(partnerId: string, url: string, to: PhotoMove, actorEmail: string): Promise<string[]> {
  return changePhotos(partnerId, actorEmail, "listing.photo.move", { url, to }, (photos) => {
    const next = movePhoto(photos, url, to);
    if (!next) throw gone();
    return next;
  });
}

/** Takes the photo off the page first, then deletes its files. `filesDeleted` is false if storage refused. */
export async function removeListingPhoto(store: StorageProvider, partnerId: string, url: string, actorEmail: string): Promise<{ photos: string[]; filesDeleted: boolean }> {
  const photos = await changePhotos(partnerId, actorEmail, "listing.photo.remove", { url }, (all) => {
    if (!all.includes(url)) throw gone();
    return all.filter((p) => p !== url);
  });
  // Only files this Partner uploaded are ours to delete; older listings may point at shared site photos.
  const own = store.publicUrl(`partners/${partnerId}/`);
  if (!url.startsWith(own)) return { photos, filesDeleted: true };
  const name = `partners/${partnerId}/${url.slice(own.length).replace(/\.webp$/, "")}`;
  try {
    await store.remove(["", ...MEDIA_WIDTHS.map((w) => `-${w}`)].map((s) => `${name}${s}.webp`));
    return { photos, filesDeleted: true };
  } catch (err) {
    console.error("photo delete failed", name, err);
    return { photos, filesDeleted: false };
  }
}
