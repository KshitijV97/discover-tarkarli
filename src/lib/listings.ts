/**
 * Pure helpers for public listings: contact links and display labels.
 * No I/O, so client and server can both import it.
 */
import { formatINR, type Paise } from "@/lib/money";

export type PartnerType = "stay" | "food" | "shop" | "experience";
export type AcKind = "ac" | "non_ac" | "mixed";

export interface Listing {
  id: string;
  partnerId: string;
  partnerSlug: string;
  partnerName: string;
  partnerType: PartnerType;
  title: string;
  tagline: string;
  summary: string;
  body: string;
  area: string;
  mapsUrl: string | null;
  phoneWhatsapp: string | null;
  phoneCall: string | null;
  photos: string[];
  highlights: string[];
  roomCount: number | null;
  ac: AcKind | null;
  /** Lowest price per night, excluding GST. Null = ask the Partner. */
  priceFrom: Paise | null;
  /** Online booking page on this site. Null = enquiry only. */
  bookPath: string | null;
  lat: number | null;
  lng: number | null;
  updatedAt: Date;
}

/** Where a visitor reads about a listing. Stays keep `/stays/`; every other kind of Partner is under `/local/`. */
export const listingPath = (l: Pick<Listing, "partnerSlug" | "partnerType">) =>
  `/${l.partnerType === "stay" ? "stays" : "local"}/${l.partnerSlug}`;

export const TYPE_LABEL: Record<PartnerType, string> = { stay: "Stay", food: "Food", shop: "Shop", experience: "Experience" };

const digits = (phone: string) => phone.replace(/\D/g, "");

/** Pre-filled first message for an enquiry. Moves to platform settings later (plan 03). */
export const enquiryText = (title: string, type: PartnerType = "stay") =>
  `Hi, I found ${title} on Discover Tarkarli and would like to know about ${type === "stay" ? "rooms and rates" : "what you offer and your rates"}.`;

/** wa.me click-to-chat link, or null when the Partner has no number. */
export function whatsappLink(phone: string | null, text: string): string | null {
  if (!phone || digits(phone).length < 8) return null;
  return `https://wa.me/${digits(phone)}?text=${encodeURIComponent(text)}`;
}

/** tel: link, or null when the Partner has no number. */
export function telLink(phone: string | null): string | null {
  if (!phone || digits(phone).length < 8) return null;
  return `tel:+${digits(phone)}`;
}

export const acLabel = (ac: AcKind | null): string | null =>
  ac === "ac" ? "AC" : ac === "non_ac" ? "Non-AC" : ac === "mixed" ? "AC and non-AC rooms" : null;

export const roomsLabel = (n: number | null): string | null =>
  n == null ? null : `${n} ${n === 1 ? "room" : "rooms"}`;

/** "From ₹x / night" (just "From ₹x" when it is not a stay) or an honest "Ask for rates". */
export const priceFromLabel = (p: Paise | null, type: PartnerType = "stay"): string =>
  p == null ? "Ask for rates" : `From ${formatINR(p)}${type === "stay" ? " / night" : ""}`;
