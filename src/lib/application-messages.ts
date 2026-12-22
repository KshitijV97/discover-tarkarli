import type { EmailMessage } from "@/lib/email";

/** Emails about Partner applications (pure). Sent only when email is set up; the site shows the same facts. */
type Msg = Omit<EmailMessage, "to">;

export const newApplicationMessage = (business: string, site: string): Msg => ({
  subject: `New Partner application: ${oneLine(business)}`,
  text: `${oneLine(business)} has applied to join Discover Tarkarli.\n\nReview it: ${site}/admin/applications`,
});

export function decisionMessage(o: { kind: "approve" | "changes" | "decline"; business: string; note?: string; path?: string | null; site: string }): Msg {
  const b = oneLine(o.business);
  if (o.kind === "approve") {
    return { subject: `${b} is live on Discover Tarkarli`, text: `Good news: ${b} is approved and live.\n\nYour page: ${o.site}${o.path ?? ""}\nYour console: ${o.site}/console` };
  }
  if (o.kind === "changes") {
    return { subject: `A few changes needed for ${b}`, text: `Before we can list ${b}, please update your application:\n\n${o.note ?? ""}\n\nEdit it here: ${o.site}/partners/apply` };
  }
  return { subject: `Your application for ${b}`, text: `Thank you for applying. We can't list ${b} at the moment.\n\n${o.note ?? ""}` };
}

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
