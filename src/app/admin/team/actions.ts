"use server";

import { revalidatePath } from "next/cache";
import { googleEnabled } from "@/auth";
import { inviteMessage, inviteSchema } from "@/lib/auth/invite";
import { sendEmail, type EmailOutcome } from "@/lib/email";
import { siteUrl } from "@/lib/server/notify";
import { requirePlatformAdmin } from "@/lib/server/session";
import { INVITE_TTL_HOURS, invitePerson, removeAccess, TeamError } from "@/lib/server/platform-team-repo";


export type InviteState =
  | { ok: false; error: string }
  | { ok: true; email: string; link: string; message: string; emailed: EmailOutcome }
  | undefined;

/** Platform admins only: give someone access and return their setup link, shown once. */
export async function inviteAction(_prev: InviteState, form: FormData): Promise<InviteState> {
  const admin = await requirePlatformAdmin("/admin/team");
  const parsed = inviteSchema.safeParse({
    email: form.get("email") ?? "", name: form.get("name") ?? undefined, role: form.get("role") ?? undefined, partner: form.get("partner") ?? undefined,
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  try {
    const { token, place } = await invitePerson(parsed.data, admin.email ?? admin.id);
    const link = `${siteUrl().replace(/\/+$/, "")}/setup/${token}`;
    const msg = inviteMessage({ name: parsed.data.name, email: parsed.data.email, link, google: googleEnabled, place, hours: INVITE_TTL_HOURS });
    const emailed = await sendEmail({ to: parsed.data.email, ...msg });
    revalidatePath("/admin/team");
    return { ok: true, email: parsed.data.email, link, message: msg.text, emailed };
  } catch (err) {
    if (err instanceof TeamError) return { ok: false, error: err.message };
    throw err;
  }
}

export async function removeAccessAction(form: FormData): Promise<void> {
  const admin = await requirePlatformAdmin("/admin/team");
  const slug = String(form.get("partner") ?? "");
  try {
    await removeAccess(String(form.get("userId") ?? ""), slug ? { kind: "partner", slug } : { kind: "platform" }, { id: admin.id, email: admin.email ?? admin.id });
  } catch (err) {
    if (!(err instanceof TeamError)) throw err; // the page never offers this; a crafted request changes nothing
  }
  revalidatePath("/admin/team");
}
