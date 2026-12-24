import "server-only";
import { currentPartnerId, inPartnerTransaction, partnerSql, scoped, withPartner } from "./db";
import { partnerForWhatsappNumber } from "./partner-context";
import { getSettings } from "./settings-repo";
import { notify } from "./notify";
import { formatDate } from "@/lib/dates";
import { metaSender, NotSentError, type OutgoingMessage, type WhatsappSender } from "@/lib/whatsapp/cloud-api";
import { allowanceMonth, IN_FLIGHT_DAYS, refusal, type AllowanceRefusal, type AllowanceRules, type AllowanceUse, type SendKind } from "@/lib/whatsapp/allowance";
import { CHAT_RETENTION_DAYS } from "@/lib/whatsapp/retention";
import type { DeliveryUpdate } from "@/lib/whatsapp/statuses";

/**
 * The ONE way to send on our WhatsApp number: every message, from staff or the agent, goes through
 * here and counts towards the month's allowance (plan 16 S2, ADR 037).
 */
export interface WhatsappSend {
  to: OutgoingMessage["to"];
  text: string;
  kind: SendKind;
  /** A chat about the Platform or another business, not about this Partner. Uses only what is left of the Partner's share. */
  forPlatform: boolean;
  /** Names this one message. The same key never sends twice, so retries are safe. */
  key: string;
}
export type WhatsappSendResult =
  | { status: "sent"; messageId: string | null }
  | { status: "refused"; reason: AllowanceRefusal | "not_configured" }
  /** This key was already used by a message that went out, or may have. */
  | { status: "duplicate" }
  /** Meta refused it, nothing went out. The same key may be tried again. */
  | { status: "failed"; error: string }
  /** No clear answer: it may have gone out, so it stays counted. Send again only with a new key, on a person's word. */
  | { status: "unknown"; error: string };

export interface WhatsappAllowance extends AllowanceUse { limit: number; reminderAt: number; month: string }

/** Call it outside `withPartner`: the place in the count must be saved before Meta is asked to send. */
export async function sendWhatsappMessage(msg: WhatsappSend, sender: WhatsappSender = metaSender): Promise<WhatsappSendResult> {
  if (inPartnerTransaction()) throw new Error("sendWhatsappMessage inside an open transaction: the count would not be saved before sending");
  const number = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const partnerId = number && partnerForWhatsappNumber(number);
  if (!number || !partnerId || !process.env.WHATSAPP_ACCESS_TOKEN) return { status: "refused", reason: "not_configured" };

  const place = await withPartner(partnerId, () => reserve(number, msg));
  const result = "result" in place ? place.result : await deliver(partnerId, number, place.id, msg, sender);
  // After sending, so the guest never waits for it.
  if (place.near) await remind(partnerId, number, place.near).catch((err) => console.error("[whatsapp] allowance reminder failed:", (err as Error).message));
  return result;
}

async function deliver(partnerId: string, number: string, id: string, msg: WhatsappSend, sender: WhatsappSender): Promise<WhatsappSendResult> {
  try {
    const { messageId } = await sender.send({ phoneNumberId: number, to: msg.to, text: msg.text, reference: id });
    // The message is out. If this note fails, Meta's updates still find the row by our reference.
    await withPartner(partnerId, async () => { await partnerSql()`update whatsapp_sends set provider_message_id = ${messageId} where id = ${id}`; })
      .catch((err) => console.error("[whatsapp] sent, but its id was not saved:", (err as Error).message));
    return { status: "sent", messageId };
  } catch (err) {
    const error = String((err as Error).message ?? err);
    if (!(err instanceof NotSentError)) {
      console.error("[whatsapp] no clear answer from Meta, the message stays counted:", error);
      return { status: "unknown", error };
    }
    await withPartner(partnerId, async () => { await partnerSql()`update whatsapp_sends set failed_at = now() where id = ${id}`; });
    return { status: "failed", error };
  }
}

type AllowanceMonth = ReturnType<typeof allowanceMonth>;
/** The month travels along: Meta may answer after midnight on the last day. */
type NearLimit = { used: number; rules: AllowanceRules; month: AllowanceMonth };

/** Take a place in this month's count, one sender at a time per number. */
async function reserve(number: string, msg: WhatsappSend): Promise<({ id: string } | { result: WhatsappSendResult }) & { near?: NearLimit }> {
  const rules = (await getSettings()).whatsapp;
  const sql = partnerSql();
  await lockNumber(number);
  const [same] = await sql`select 1 from whatsapp_sends where dedupe_key = ${msg.key} and (failed_at is null or delivered_at is not null)`;
  if (same) return { result: { status: "duplicate" } };
  const month = allowanceMonth(new Date(), rules.timezone);
  const before = await readUse(number, month);
  const reason = refusal(before, rules, msg);
  const used = before.used + (reason ? 0 : 1);
  const near = used >= rules.reminderAt || used >= rules.monthlyLimit ? { used, rules, month } : undefined;
  if (reason) return { result: { status: "refused", reason }, near };
  const [row] = await sql<{ id: string }[]>`
    insert into whatsapp_sends (partner_id, phone_number_id, dedupe_key, kind, for_platform)
    values (${currentPartnerId()}, ${number}, ${msg.key}, ${msg.kind}, ${msg.forPlatform}) returning id`;
  return { id: row.id, near };
}

/** Held until the transaction ends, so the next sender counts this one's row. */
const lockNumber = (number: string) => partnerSql()`select pg_advisory_xact_lock(hashtextextended(${`whatsapp_sends:${number}`}, 0))`;

/**
 * Meta counts a message in the month it is delivered. One still on its way may be delivered this
 * month whenever it was sent, so it counts now until Meta reports it or stops trying.
 */
async function readUse(number: string, { start }: AllowanceMonth): Promise<AllowanceUse> {
  const [r] = await partnerSql()<{ used: number; platform_used: number }[]>`
    select count(*)::int as used, (count(*) filter (where for_platform))::int as platform_used
    from whatsapp_sends
    where phone_number_id = ${number}
      and (delivered_at >= ${start}
           or (delivered_at is null and failed_at is null and created_at > now() - make_interval(days => ${IN_FLIGHT_DAYS})))`;
  return { used: r.used, platformUsed: r.platform_used };
}

/** This month's count, for staff screens. */
export const getWhatsappAllowance = scoped(async function getWhatsappAllowance(): Promise<WhatsappAllowance> {
  const rules = (await getSettings()).whatsapp;
  const month = allowanceMonth(new Date(), rules.timezone);
  const use = await readUse(process.env.WHATSAPP_PHONE_NUMBER_ID ?? "", month);
  return { ...use, limit: rules.monthlyLimit, reminderAt: rules.reminderAt, month: month.key };
});

/** Tell the owner once a month at the reminder, and once at the limit. */
async function remind(partnerId: string, number: string, { used, rules, month }: NearLimit) {
  const stopped = used >= rules.monthlyLimit;
  const until = formatDate(month.nextStart);
  await withPartner(partnerId, () => notify("whatsapp.allowance", {
    dedupeKey: `whatsapp.allowance:${number}:${month.key}:${stopped ? "stopped" : "low"}`,
    vars: {
      used: String(used), limit: String(rules.monthlyLimit),
      effect: stopped
        ? `Nothing more goes out on this number until ${until}. Guests can still write, so please call them.`
        : `Until ${until} only short handover notes go out on this number. Staff and automatic replies are paused.`,
    },
  }));
}

/** Save what became of each message. Throws when the database does, so Meta sends the update again. */
export async function recordDeliveryUpdates(updates: DeliveryUpdate[]): Promise<void> {
  for (const u of updates) {
    const partnerId = partnerForWhatsappNumber(u.phoneNumberId);
    if (partnerId) await withPartner(partnerId, () => recordUpdate(u));
  }
}

async function recordUpdate(u: DeliveryUpdate) {
  const sql = partnerSql();
  const mine = sql`phone_number_id = ${u.phoneNumberId} and (id::text = ${u.reference} or provider_message_id = ${u.messageId})`;
  if (u.outcome === "failed") {
    await sql`update whatsapp_sends set failed_at = ${u.at} where ${mine} and delivered_at is null and failed_at is null`;
    return;
  }
  await lockNumber(u.phoneNumberId);
  const known = await sql`update whatsapp_sends set delivered_at = least(delivered_at, ${u.at}), provider_message_id = coalesce(provider_message_id, ${u.messageId}) where ${mine}`;
  if (known.count > 0) return;
  // Delivered on our number but not sent by the app, such as a test from Meta's dashboard. It uses the allowance too.
  await sql`
    insert into whatsapp_sends (partner_id, phone_number_id, kind, provider_message_id, created_at, delivered_at)
    values (${currentPartnerId()}, ${u.phoneNumberId}, 'outside', ${u.messageId}, ${u.at}, ${u.at})`;
}

/** Delete records too old to matter for any count. Returns how many. */
export const deleteOldSends = scoped(async function deleteOldSends(): Promise<number> {
  const res = await partnerSql()`delete from whatsapp_sends where created_at < now() - make_interval(days => ${CHAT_RETENTION_DAYS})`;
  return res.count;
});
