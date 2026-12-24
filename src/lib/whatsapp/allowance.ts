import type { AppSettings } from "@/lib/settings";
import { todayInTz, zonedTimeToUtc, type ISODate } from "@/lib/dates";

/**
 * Pure rules of the monthly WhatsApp allowance (plan 16 S2, ADR 037). Meta delivers 1,000 service
 * messages a month free on each number, counted when delivered, from midnight on the 1st in the
 * account's time zone. Our number has no payment method, so Meta delivers nothing beyond that.
 */
export type AllowanceRules = AppSettings["whatsapp"];

/** Days a sent message may still be delivered: Meta keeps trying for 30. One day more for a late update. */
export const IN_FLIGHT_DAYS = 31;

export interface AllowanceUse {
  /** Delivered this month, plus everything still on its way. */
  used: number;
  /** The part of `used` that went to Platform chats. */
  platformUsed: number;
}

/** `handover`: a short note that a person will take over. It may use the last places of the month. */
export type SendKind = "reply" | "handover";
export type AllowanceRefusal = "limit_reached" | "handover_only" | "platform_share_used";

/** Why a message may not go out now, or null when it may. */
export function refusal(use: AllowanceUse, rules: AllowanceRules, msg: { kind: SendKind; forPlatform: boolean }): AllowanceRefusal | null {
  if (use.used >= rules.monthlyLimit) return "limit_reached";
  if (msg.forPlatform && use.platformUsed >= rules.monthlyLimit - rules.partnerShare) return "platform_share_used";
  if (msg.kind !== "handover" && use.used >= rules.reminderAt) return "handover_only";
  return null;
}

/** The allowance month `now` falls in. */
export function allowanceMonth(now: Date, timezone: string): { key: string; start: Date; nextStart: ISODate } {
  const key = todayInTz(timezone, now).slice(0, 7);
  const [year, month] = key.split("-").map(Number);
  const next = month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, "0")}`;
  return { key, start: zonedTimeToUtc(`${key}-01`, "00:00", timezone), nextStart: `${next}-01` };
}
