"use server";

import { revalidatePath } from "next/cache";
import { newApplicationMessage } from "@/lib/application-messages";
import { emailEnabled, sendEmail } from "@/lib/email";
import { readForm, type FieldErrors } from "@/lib/partner-application";
import { siteUrl } from "@/lib/server/notify";
import { ApplicationError, platformAdminEmails, saveApplication } from "@/lib/server/platform-applications-repo";
import { requireUser } from "@/lib/server/session";

export type ApplyState = { saved?: boolean; error?: string; fields?: FieldErrors } | undefined;

export async function applyAction(_prev: ApplyState, data: FormData): Promise<ApplyState> {
  const user = await requireUser("/partners/apply");
  const submit = data.get("intent") === "submit";
  const form = readForm((n) => data.get(n));
  if (submit && data.get("confirm") !== "yes") {
    await save(user.id, form, false);
    return { error: "Please confirm that you run this business.", fields: {} };
  }
  const failed = await save(user.id, form, submit);
  if (failed) return failed;
  if (submit) {
    if (emailEnabled()) {
      const msg = newApplicationMessage(form.businessName ?? "A business", siteUrl());
      await Promise.all((await platformAdminEmails()).map((to) => sendEmail({ to, ...msg })));
    }
    revalidatePath("/partners/apply");
    return undefined;
  }
  return { saved: true };
}

async function save(userId: string, form: ReturnType<typeof readForm>, submit: boolean): Promise<ApplyState> {
  try {
    await saveApplication(userId, form, submit);
  } catch (err) {
    if (err instanceof ApplicationError) return { error: err.message, fields: err.fields };
    throw err;
  }
}
