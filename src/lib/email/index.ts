import "server-only";
import { postJson } from "@/lib/notifications/channels/http";

/**
 * Account email (setup links). Off until a provider is set, so callers must always have another way to
 * hand over the message. Booking messages do not use this: they go through `notify()`.
 *
 * Env: EMAIL_PROVIDER ("resend"), EMAIL_FROM ("Discover Tarkarli <hello@discovertarkarli.com>"), RESEND_API_KEY.
 * To add a provider: implement `EmailProvider` and add it to PROVIDERS.
 */
export interface EmailMessage { to: string; subject: string; text: string }
export interface EmailProvider {
  isConfigured(): boolean;
  send(msg: EmailMessage & { from: string }): Promise<void>;
}
export type EmailOutcome = "sent" | "failed" | "off";

const resend: EmailProvider = {
  isConfigured: () => !!process.env.RESEND_API_KEY,
  async send({ from, to, subject, text }) {
    await postJson("https://api.resend.com/emails", {
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
      body: { from, to: [to], subject, text },
    });
  },
};
const PROVIDERS: Record<string, EmailProvider> = { resend };

function active(): EmailProvider | null {
  const p = PROVIDERS[process.env.EMAIL_PROVIDER?.toLowerCase() ?? ""];
  return p && process.env.EMAIL_FROM && p.isConfigured() ? p : null;
}

export const emailEnabled = () => active() !== null;

/** Never throws: the caller has already saved its work and shows the outcome. The message body is never logged. */
export async function sendEmail(msg: EmailMessage): Promise<EmailOutcome> {
  const provider = active();
  if (!provider) return "off";
  try {
    await provider.send({ ...msg, from: process.env.EMAIL_FROM! });
    return "sent";
  } catch (err) {
    console.error("[email] send failed:", (err as Error).message);
    return "failed";
  }
}
