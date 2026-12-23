"use server";

import { revalidatePath } from "next/cache";
import type { PhotoMove } from "@/lib/listing-photos";
import { PhotoError } from "@/lib/server/photo-image";
import { addListingPhoto, getListingPhotos, moveListingPhoto, removeListingPhoto } from "@/lib/server/platform-listing-photos";
import { requirePartnerOwner } from "@/lib/server/session";
import { storage } from "@/lib/storage";

/** `photos` is the order now saved, or absent when nothing changed. */
export interface PhotoResult { photos?: string[]; error?: string }

const OFF = "Photo uploads are not switched on yet.";

/** Checks the owner, runs the change, and turns problems into a message. */
async function change(slug: string, run: (partnerId: string, actor: string) => Promise<PhotoResult>): Promise<PhotoResult> {
  const listing = await getListingPhotos(String(slug));
  const user = await requirePartnerOwner(listing?.partnerId ?? null, "/console");
  if (!listing) return { error: "This listing no longer exists." };
  try {
    const result = await run(listing.partnerId, user.email ?? user.id);
    revalidatePath("/", "layout"); // the cover also shows on the home page
    return result;
  } catch (err) {
    if (err instanceof PhotoError) return { error: err.message };
    throw err;
  }
}

export async function addPhotoAction(slug: string, data: FormData): Promise<PhotoResult> {
  return change(slug, async (partnerId, actor) => {
    const store = storage();
    if (!store) return { error: OFF };
    const file = data.get("photo");
    if (!(file instanceof File)) return { error: "Choose a photo." };
    return { photos: await addListingPhoto(store, partnerId, Buffer.from(await file.arrayBuffer()), actor) };
  });
}

export async function movePhotoAction(slug: string, url: string, to: PhotoMove): Promise<PhotoResult> {
  return change(slug, async (partnerId, actor) => ({ photos: await moveListingPhoto(partnerId, String(url), to, actor) }));
}

export async function removePhotoAction(slug: string, url: string): Promise<PhotoResult> {
  return change(slug, async (partnerId, actor) => {
    const store = storage();
    if (!store) return { error: OFF };
    const { photos, filesDeleted } = await removeListingPhoto(store, partnerId, String(url), actor);
    return { photos, error: filesDeleted ? undefined : "The photo is off your page, but its file could not be deleted. Ask us to delete it." };
  });
}
