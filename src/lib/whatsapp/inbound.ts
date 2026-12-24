import { z } from "zod";
import { hmacHex, safeEqual } from "@/lib/hmac";

/**
 * Pure reading of Meta's WhatsApp Cloud API webhooks (plan 16 S1). No I/O.
 * Meta adds fields and message types without notice, so anything unknown is
 * tolerated: one message we cannot read never costs us the others.
 */
export interface InboundMessage {
  /** Meta's id of OUR number: tells which Partner the message is for. */
  phoneNumberId: string;
  /** Meta's message id. The same message can be delivered more than once. */
  messageId: string;
  /** Meta's id for the guest. Guests with a WhatsApp username may have no visible phone number. */
  userId: string;
  phone: string | null;
  name: string | null;
  /** Meta's type: text, image, audio, location… */
  kind: string;
  /** What the guest wrote, tapped or put under a photo; null when there are no words. */
  text: string | null;
  sentAt: Date;
}

/** Postgres text cannot hold a zero byte; a failed save would make Meta resend for hours. */
const text = z.string().transform((s) => s.replaceAll("\u0000", ""));
const words = text.optional().catch(undefined);
const caption = z.object({ caption: words }).optional().catch(undefined);
const title = z.object({ title: words }).optional().catch(undefined);

/** Meta sends times as seconds since 1970. */
export const metaTimestamp = z.coerce.string().regex(/^\d{1,11}$/).transform((s) => new Date(Number(s) * 1000));

const guestId = z.string().min(1).optional().catch(undefined);

const messageSchema = z.object({
  id: z.string().min(1),
  timestamp: metaTimestamp,
  type: z.string().min(1),
  from: guestId,
  from_user_id: guestId,
  text: z.object({ body: words }).optional().catch(undefined),
  button: z.object({ text: words }).optional().catch(undefined),
  interactive: z.object({ button_reply: title, list_reply: title }).optional().catch(undefined),
  image: caption, video: caption, document: caption,
});
const contactSchema = z.object({
  wa_id: guestId,
  user_id: guestId,
  profile: z.object({ name: words }).optional().catch(undefined),
});
const valueSchema = z.object({
  metadata: z.object({ phone_number_id: z.string().min(1) }),
  contacts: z.array(z.unknown()).catch([]),
  messages: z.array(z.unknown()),
});
const envelopeSchema = z.object({
  entry: z.array(z.object({
    changes: z.array(z.object({ field: z.string(), value: z.unknown() }).nullable().catch(null)),
  }).nullable().catch(null)),
});

export const readable = <T extends z.ZodTypeAny>(schema: T, items: unknown[], onUnread?: (reason: string) => void): z.output<T>[] =>
  items.flatMap((i) => {
    const r = schema.safeParse(i);
    if (r.success) return [r.data];
    onUnread?.(`unreadable field: ${r.error.issues.map((e) => e.path.join(".") || "message").join(", ")}`);
    return [];
  });

/** The parts of a webhook call about messages on our numbers: guests' messages and delivery updates. */
export function messageChanges(body: unknown): unknown[] {
  const envelope = envelopeSchema.safeParse(body);
  if (!envelope.success) return [];
  return envelope.data.entry.flatMap((e) => e?.changes ?? []).filter((c) => c?.field === "messages").map((c) => c!.value);
}

/**
 * Every guest message in one webhook call. Delivery updates and WhatsApp's own notices are left out.
 * `onUnread` hears about each message we had to skip: field names only, never what the guest wrote.
 */
export function parseInbound(body: unknown, onUnread?: (reason: string) => void): InboundMessage[] {
  return readable(valueSchema, messageChanges(body)).flatMap((value) => {
    const contacts = readable(contactSchema, value.contacts);
    return readable(messageSchema, value.messages, onUnread).flatMap((m) => {
      if (m.type === "system") return [];
      const userId = m.from_user_id ?? m.from;
      if (!userId) { onUnread?.("no sender"); return []; }
      const contact = contacts.find((c) => (c.user_id && c.user_id === m.from_user_id) || (c.wa_id && c.wa_id === m.from));
      return [{
        phoneNumberId: value.metadata.phone_number_id,
        messageId: m.id,
        userId,
        phone: m.from ? `+${m.from.replace(/\D/g, "")}` : null,
        name: contact?.profile?.name?.trim() || null,
        kind: m.type,
        text: m.text?.body ?? m.button?.text
          ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title
          ?? m.image?.caption ?? m.video?.caption ?? m.document?.caption ?? null,
        sentAt: m.timestamp,
      }];
    });
  });
}

/** `X-Hub-Signature-256` is `sha256=` plus the HMAC of the raw body, keyed with the Meta app's secret. */
export function verifySignature(rawBody: string, header: string | null, appSecret: string | undefined): boolean {
  return !!appSecret && !!header && safeEqual(`sha256=${hmacHex(appSecret, rawBody)}`, header);
}
