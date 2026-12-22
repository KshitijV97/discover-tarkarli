"use server";

import { revalidatePath } from "next/cache";
import { readForm, type FieldErrors } from "@/lib/partner-application";
import { getEditableListing, ListingEditError, saveListing } from "@/lib/server/platform-listing-editor";
import { requirePartnerOwner } from "@/lib/server/session";

export type EditListingState = { saved?: boolean; error?: string; fields?: FieldErrors } | undefined;

export async function saveListingAction(_prev: EditListingState, data: FormData): Promise<EditListingState> {
  const slug = String(data.get("slug") ?? "");
  const listing = await getEditableListing(slug);
  const user = await requirePartnerOwner(listing?.partnerId ?? null, "/console");
  if (!listing) return { error: "This listing no longer exists." };
  try {
    await saveListing(listing.partnerId, String(data.get("version") ?? ""), readForm((n) => data.get(n)), user.email ?? user.id);
  } catch (err) {
    if (err instanceof ListingEditError) return { error: err.message, fields: err.fields };
    throw err;
  }
  revalidatePath("/", "layout"); // the listing also shows on the home page
  return { saved: true };
}
