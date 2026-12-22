"use server";

import { revalidatePath } from "next/cache";
import { decisionMessage } from "@/lib/application-messages";
import { sendEmail, type EmailOutcome } from "@/lib/email";
import { siteUrl } from "@/lib/server/notify";
import { ApplicationError, decideApplication, type Decision } from "@/lib/server/platform-applications-repo";
import { requirePlatformAdmin } from "@/lib/server/session";

export type DecideState = { ok: true; text: string } | { ok: false; error: string } | undefined;

const EMAILED: Record<EmailOutcome, string> = {
  sent: "We emailed them.", failed: "The email could not be sent, so let them know yourself.", off: "Let them know: they also see it on their application page.",
};
const DONE = { approve: "is approved and live", changes: "was sent back for changes", decline: "was declined" } as const;

export async function decideAction(_prev: DecideState, form: FormData): Promise<DecideState> {
  const admin = await requirePlatformAdmin("/admin/applications");
  const kind = String(form.get("decision") ?? "");
  const note = String(form.get("note") ?? "").trim().slice(0, 1000);
  if (kind !== "approve" && kind !== "changes" && kind !== "decline") return { ok: false, error: "Choose what to do." };
  if (kind !== "approve" && !note) return { ok: false, error: "Write a note first, so they know what to change or why." };
  const decision: Decision = kind === "approve" ? { kind } : { kind, note };
  try {
    const r = await decideApplication(String(form.get("id") ?? ""), String(form.get("submittedAt") ?? ""), decision, admin.email ?? admin.id);
    const emailed = r.applicantEmail
      ? await sendEmail({ to: r.applicantEmail, ...decisionMessage({ kind, business: r.businessName, note, path: r.path, site: siteUrl() }) })
      : "off";
    revalidatePath("/", "layout");
    return { ok: true, text: `${r.businessName} ${DONE[kind]}. ${EMAILED[emailed]}` };
  } catch (err) {
    if (err instanceof ApplicationError) return { ok: false, error: err.message };
    throw err;
  }
}
