import "server-only";
import { currentPartnerId, partnerSql, scoped, withPartner } from "./db";
import { partnerForWhatsappNumber } from "./partner-context";
import type { InboundMessage } from "@/lib/whatsapp/inbound";
import { CHAT_RETENTION_DAYS } from "@/lib/whatsapp/retention";

/**
 * Save guests' messages, each once however often Meta delivers it. Throws when the database does, so
 * the webhook can ask Meta to send again: messages saved before the failure are then skipped.
 */
export async function saveInboundMessages(messages: InboundMessage[]): Promise<void> {
  for (const m of messages) {
    const partnerId = partnerForWhatsappNumber(m.phoneNumberId);
    if (!partnerId) {
      console.warn(`[whatsapp] message for a number that is not ours (phone_number_id ${m.phoneNumberId}), not saved`);
      continue;
    }
    await withPartner(partnerId, () => saveMessage(m));
  }
}

async function saveMessage(m: InboundMessage) {
  const sql = partnerSql();
  // Messages can arrive out of order: only a newer one changes the name and the time, and a known phone number is never lost.
  const [chat] = await sql<{ id: string }[]>`
    insert into whatsapp_conversations as c (partner_id, phone_number_id, user_id, guest_phone, guest_name, last_message_at)
    values (${currentPartnerId()}, ${m.phoneNumberId}, ${m.userId}, ${m.phone}, ${m.name}, ${m.sentAt})
    on conflict (partner_id, phone_number_id, user_id) do update set
      guest_phone = coalesce(case when excluded.last_message_at >= c.last_message_at then excluded.guest_phone end, c.guest_phone, excluded.guest_phone),
      guest_name  = coalesce(case when excluded.last_message_at >= c.last_message_at then excluded.guest_name end, c.guest_name, excluded.guest_name),
      last_message_at = greatest(c.last_message_at, excluded.last_message_at)
    returning id`;
  await sql`
    insert into whatsapp_messages (partner_id, conversation_id, provider_message_id, kind, body, sent_at)
    values (${currentPartnerId()}, ${chat.id}, ${m.messageId}, ${m.kind}, ${m.text}, ${m.sentAt})
    on conflict (partner_id, provider_message_id) do nothing`;
}

/** Delete chats whose last message is older than we promise to keep them. Returns how many. */
export const deleteOldChats = scoped(async function deleteOldChats(): Promise<number> {
  const res = await partnerSql()`
    delete from whatsapp_conversations where last_message_at < now() - make_interval(days => ${CHAT_RETENTION_DAYS})`;
  return res.count;
});
