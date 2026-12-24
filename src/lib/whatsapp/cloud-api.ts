import { HttpError, postJson } from "@/lib/notifications/channels/http";

/**
 * Sending through Meta's WhatsApp Cloud API. Only `lib/server/whatsapp-send.ts` may use this: it
 * holds the monthly allowance (a unit test guards it).
 * Env: WHATSAPP_ACCESS_TOKEN, optional WHATSAPP_API_VERSION.
 */
export interface OutgoingMessage {
  phoneNumberId: string;
  /** The guest's phone (E.164), or Meta's id for a guest whose number we never saw. */
  to: { phone: string } | { userId: string };
  text: string;
  /** Our own id for the message. Meta repeats it in every delivery update. */
  reference: string;
}
export interface WhatsappSender { send(msg: OutgoingMessage): Promise<{ messageId: string | null }> }

/** Meta refused the message, so it certainly did not go out. Any other error leaves that open. */
export class NotSentError extends Error {}

export const metaSender: WhatsappSender = {
  async send({ phoneNumberId, to, text, reference }) {
    const version = process.env.WHATSAPP_API_VERSION || "v27.0";
    try {
      const res = await postJson(`https://graph.facebook.com/${version}/${phoneNumberId}/messages`, {
        headers: { Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}` },
        body: {
          messaging_product: "whatsapp", recipient_type: "individual",
          ...("phone" in to ? { to: to.phone.replace(/^\+/, "") } : { recipient: to.userId }),
          type: "text", text: { preview_url: true, body: text },
          biz_opaque_callback_data: reference,
        },
      });
      return { messageId: (res.messages as { id: string }[] | undefined)?.[0]?.id ?? null };
    } catch (err) {
      if (err instanceof HttpError && err.status >= 400 && err.status < 500 && err.status !== 408) throw new NotSentError(err.message);
      throw err;
    }
  },
};
