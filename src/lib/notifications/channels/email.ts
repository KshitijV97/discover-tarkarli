import type { NotificationChannel } from "../types";
import { emailEnabled, sendEmail } from "@/lib/email";

/** Email to staff, through the same provider as account email (EMAIL_PROVIDER, EMAIL_FROM). The first line is the subject. */
export const emailChannel: NotificationChannel = {
  name: "email",
  isConfigured: emailEnabled,
  async send(msg) {
    const subject = msg.text.split("\n")[0].slice(0, 120);
    const outcome = await sendEmail({ to: msg.to, subject, text: msg.text });
    if (outcome !== "sent") throw new Error(`email ${outcome}`);
    return {};
  },
};
