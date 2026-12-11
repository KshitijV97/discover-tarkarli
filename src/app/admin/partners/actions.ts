"use server";

import { revalidatePath } from "next/cache";
import { requirePlatformAdmin } from "@/lib/server/session";
import { PartnerError, setPartnerStatus } from "@/lib/server/platform-partners-repo";

/** Owner-only: list or hide a Partner on the public site. */
export async function setPartnerStatusAction(data: FormData): Promise<void> {
  const admin = await requirePlatformAdmin("/admin/partners");
  const slug = String(data.get("slug") ?? "");
  const status = data.get("status") === "active" ? "active" : "suspended";
  try {
    await setPartnerStatus(slug, status, admin.email ?? admin.id);
  } catch (err) {
    if (!(err instanceof PartnerError)) throw err;
  }
  revalidatePath("/", "layout");
}
