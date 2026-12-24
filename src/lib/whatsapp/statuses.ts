import { z } from "zod";
import { messageChanges, metaTimestamp, readable } from "./inbound";

/** One delivery update from Meta about a message sent on our number. */
export interface DeliveryUpdate {
  phoneNumberId: string;
  messageId: string;
  /** The reference we sent with the message; null when it was not sent by the app. */
  reference: string | null;
  outcome: "delivered" | "failed";
  at: Date;
}

/** Meta may skip "delivered" when the guest reads at once. "sent" says nothing about delivery, so it is left out. */
const OUTCOME: Record<string, DeliveryUpdate["outcome"] | undefined> = { delivered: "delivered", read: "delivered", played: "delivered", failed: "failed" };

const valueSchema = z.object({ metadata: z.object({ phone_number_id: z.string().min(1) }), statuses: z.array(z.unknown()) });
const statusSchema = z.object({
  id: z.string().min(1),
  status: z.string(),
  timestamp: metaTimestamp,
  biz_opaque_callback_data: z.string().nullish().catch(null),
});

/** Every delivery update in one webhook call. Pure, and as tolerant as `parseInbound`. */
export function parseStatuses(body: unknown): DeliveryUpdate[] {
  return readable(valueSchema, messageChanges(body)).flatMap((value) =>
    readable(statusSchema, value.statuses).flatMap((s) => {
      const outcome = Object.hasOwn(OUTCOME, s.status) ? OUTCOME[s.status] : undefined;
      if (!outcome) return [];
      return [{ phoneNumberId: value.metadata.phone_number_id, messageId: s.id, reference: s.biz_opaque_callback_data ?? null, outcome, at: s.timestamp }];
    }));
}
