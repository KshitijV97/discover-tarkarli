/**
 * Pure rules for counting listing views and WhatsApp and call taps (plan 13 in docs/roadmap.md).
 * No I/O: the route handler and `lib/server/enquiry-repo.ts` do the work.
 */

export type EnquiryChannel = "whatsapp" | "call";
/** What a visitor did: tapped a button, or opened the listing's page. */
export type UsageChannel = EnquiryChannel | "page";
export type EnquirySource = "card" | "detail" | "other";

/** Visitors tapping the same channel, or opening the same page, on the same listing inside one bucket count once. */
export const DEDUPE_WINDOW_MS = 10 * 60 * 1000;

/** URL segment to channel. Anything else is a 404. */
export const CHANNEL_BY_SEGMENT: Record<string, EnquiryChannel> = { wa: "whatsapp", call: "call" };

const SOURCES = new Set<string>(["card", "detail"]);

/** `?src=` is free text from the URL: only known values are stored, so it can't fill the table with junk. */
export function parseSource(raw: string | null | undefined): EnquirySource {
  return raw && SOURCES.has(raw) ? (raw as EnquirySource) : "other";
}

/** Tracked link for a listing button. The target number and text never travel in the URL. */
export function trackedLink(channel: EnquiryChannel, partnerSlug: string, src: Exclude<EnquirySource, "other">): string {
  return `/go/${channel === "whatsapp" ? "wa" : "call"}/${partnerSlug}?src=${src}`;
}

const BOT_PATTERN =
  /bot\b|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|slack|discord|linkedin|twitterbot|embedly|skypeuripreview|headless|lighthouse|pingdom|uptime|monitor|curl\/|wget|python-requests|go-http-client|okhttp|axios|node-fetch/i;

/** True when this request should not be counted: HEAD requests, crawlers, link-preview fetchers, empty agents. */
export function isUncountedRequest(method: string, userAgent: string | null | undefined): boolean {
  return method.toUpperCase() !== "GET" || isUncountedAgent(userAgent);
}

/** True for crawlers, link-preview fetchers and empty agents, whatever the request. */
export function isUncountedAgent(userAgent: string | null | undefined): boolean {
  if (!userAgent || userAgent.trim().length < 8) return true;
  return BOT_PATTERN.test(userAgent);
}

/** Start of the 10-minute bucket containing `at`, as a number. */
export const dedupeBucket = (at: Date): number => Math.floor(at.getTime() / DEDUPE_WINDOW_MS);

/** The string that is hashed into a dedupe key. The hashing itself (HMAC with a daily salt) lives on the server. */
export function dedupeMaterial(p: {
  ip: string; userAgent: string; listingId: string; channel: UsageChannel; at: Date;
}): string {
  return [p.ip, p.userAgent, p.listingId, p.channel, dedupeBucket(p.at)].join("|");
}

/** UTC calendar day, used to rotate the salt so visitors can't be followed across days. */
export const saltDay = (at: Date): string => at.toISOString().slice(0, 10);
