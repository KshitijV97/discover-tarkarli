import { z } from "zod";
import { normalizePhone } from "@/lib/booking/rules";

/** Inviting people from the console (pure): form rules and the message that carries the setup link. */

export type InviteAccess = { kind: "platform" } | { kind: "partner"; slug: string; role: "owner" | "staff" };

export const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  name: z.string().trim().max(80, "Keep the name under 80 characters.").optional().transform((v) => v || undefined),
  role: z.enum(["owner", "staff", "platform"], { message: "Choose what they can do." }),
  partner: z.string().trim().optional().transform((v) => v || undefined),
}).transform((v, ctx) => {
  if (v.role === "platform") return { email: v.email, name: v.name, access: { kind: "platform" } as InviteAccess };
  if (!v.partner) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["partner"], message: "Choose a Partner." });
    return z.NEVER;
  }
  return { email: v.email, name: v.name, access: { kind: "partner", slug: v.partner, role: v.role } as InviteAccess };
});
export interface InviteInput { email: string; name?: string; access: InviteAccess }

export interface InviteMessageInput { name?: string; email: string; link: string; google: boolean; place: string; hours: number }

/** One text for email, WhatsApp and copy-paste. */
export function inviteMessage(i: InviteMessageInput): { subject: string; text: string } {
  const lines = [
    `Hi${i.name ? ` ${i.name.split(" ")[0]}` : ""},`,
    "",
    `You've been given access to ${i.place} on Discover Tarkarli.`,
    "",
    `Set up your sign-in here (works once, within ${i.hours} hours):`,
    i.link,
    "",
    ...(i.google ? [`Or choose Google on the sign-in page, using ${i.email}.`, ""] : []),
    "This link is private. Please don't forward it.",
  ];
  return { subject: `Your access to ${i.place} on Discover Tarkarli`, text: lines.join("\n") };
}

/** WhatsApp link that opens the person's chat with the message typed in. Without a usable number, the sender picks the chat. */
export const shareOnWhatsApp = (text: string, phone = "") =>
  `https://wa.me/${normalizePhone(phone)?.slice(1) ?? ""}?text=${encodeURIComponent(text)}`;
