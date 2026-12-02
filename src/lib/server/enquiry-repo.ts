import "server-only";
import crypto from "node:crypto";
import { partnerSql, withPartner } from "./db";
import { dedupeMaterial, saltDay, type EnquiryChannel, type EnquirySource } from "@/lib/enquiry";

/** Process-local fallback so a missing AUTH_SECRET never breaks tracking; it just rotates on each cold start. */
const fallbackSecret = crypto.randomBytes(32).toString("hex");

/** Dedupe key: HMAC over (visitor, listing, channel, bucket) keyed by a salt that changes every UTC day. */
export function dedupeKey(p: { ip: string; userAgent: string; listingId: string; channel: EnquiryChannel; at: Date }): string {
  const daySalt = crypto
    .createHmac("sha256", process.env.AUTH_SECRET || fallbackSecret)
    .update(`enquiry-salt:${saltDay(p.at)}`)
    .digest();
  return crypto.createHmac("sha256", daySalt).update(dedupeMaterial(p)).digest("hex");
}

/**
 * Records one tap. Never throws: a failed write must not stop the visitor reaching
 * WhatsApp (TC-ENQ-04). Returns true only when a new event row was stored.
 */
export async function recordEnquiryClick(p: {
  partnerId: string; listingId: string; channel: EnquiryChannel; src: EnquirySource;
  ip: string; userAgent: string; at?: Date;
}): Promise<boolean> {
  try {
    const at = p.at ?? new Date();
    const key = dedupeKey({ ip: p.ip, userAgent: p.userAgent, listingId: p.listingId, channel: p.channel, at });
    const rows = await withPartner(p.partnerId, async () => partnerSql()`
      insert into usage_events (partner_id, listing_id, meter, channel, src, occurred_at, dedupe_key)
      values (${p.partnerId}, ${p.listingId}, 'enquiry_click', ${p.channel}, ${p.src}, ${at}, ${key})
      on conflict (dedupe_key) do nothing
      returning id`);
    return rows.length > 0;
  } catch (err) {
    console.error("enquiry tracking write failed", err);
    return false;
  }
}

/** Best-effort per-IP limiter (per server instance). Stops a script inflating numbers from one address. */
const hits = new Map<string, { n: number; resetAt: number }>();
export const RATE_LIMIT = { max: 30, windowMs: 60_000 };

export function allowTap(ip: string, now = Date.now()): boolean {
  if (hits.size > 5000) for (const [k, v] of hits) if (v.resetAt < now) hits.delete(k);
  const h = hits.get(ip);
  if (!h || h.resetAt < now) { hits.set(ip, { n: 1, resetAt: now + RATE_LIMIT.windowMs }); return true; }
  h.n += 1;
  return h.n <= RATE_LIMIT.max;
}

export const resetTapLimiter = () => hits.clear();
