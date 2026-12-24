import "server-only";
import crypto from "node:crypto";
import { partnerSql, withPartner } from "./db";
import { dedupeMaterial, saltDay, type EnquiryChannel, type EnquirySource, type UsageChannel } from "@/lib/enquiry";

/** Process-local fallback so a missing AUTH_SECRET never breaks tracking; it just rotates on each cold start. */
const fallbackSecret = crypto.randomBytes(32).toString("hex");

/** Dedupe key: HMAC over (visitor, listing, channel, bucket) keyed by a salt that changes every UTC day. */
export function dedupeKey(p: { ip: string; userAgent: string; listingId: string; channel: UsageChannel; at: Date }): string {
  const daySalt = crypto
    .createHmac("sha256", process.env.AUTH_SECRET || fallbackSecret)
    .update(`enquiry-salt:${saltDay(p.at)}`)
    .digest();
  return crypto.createHmac("sha256", daySalt).update(dedupeMaterial(p)).digest("hex");
}

interface Visit { partnerId: string; listingId: string; ip: string; userAgent: string; at?: Date }

/** Never throws: a failed write must not stop the visitor (TC-ENQ-04). Returns true only when a new event row was stored. */
async function record(p: Visit & { meter: "enquiry_click" | "listing_view"; channel: UsageChannel; src: EnquirySource }): Promise<boolean> {
  try {
    const at = p.at ?? new Date();
    const key = dedupeKey({ ip: p.ip, userAgent: p.userAgent, listingId: p.listingId, channel: p.channel, at });
    const rows = await withPartner(p.partnerId, async () => partnerSql()`
      insert into usage_events (partner_id, listing_id, meter, channel, src, occurred_at, dedupe_key)
      values (${p.partnerId}, ${p.listingId}, ${p.meter}, ${p.channel}, ${p.src}, ${at}, ${key})
      on conflict (dedupe_key) do nothing
      returning id`);
    return rows.length > 0;
  } catch (err) {
    console.error("usage tracking write failed", err);
    return false;
  }
}

/** Records one tap on a listing's WhatsApp or Call button. */
export const recordEnquiryClick = (p: Visit & { channel: EnquiryChannel; src: EnquirySource }) => record({ ...p, meter: "enquiry_click" });

/** Records one view of a listing's own page. */
export const recordListingView = (p: Visit) => record({ ...p, meter: "listing_view", channel: "page", src: "detail" });

export const clientIp = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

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

/** Views have their own allowance, so browsing never uses up someone's taps. */
export const allowView = (ip: string) => allowTap(`view:${ip}`);

export const resetTapLimiter = () => hits.clear();
