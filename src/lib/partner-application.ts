import { z } from "zod";
import { normalizePhone } from "@/lib/booking/rules";
import type { AcKind, Listing, PartnerType } from "@/lib/listings";
import { paiseToRupeesString } from "@/lib/money";

/** Partner application form (pure): what is asked, how it is checked, and the public slug it becomes. */

export type ApplicationStatus = "draft" | "submitted" | "changes_requested" | "approved" | "declined";
export const isEditable = (s: ApplicationStatus) => s === "draft" || s === "changes_requested";

export const PARTNER_TYPES: { value: PartnerType; label: string }[] = [
  { value: "stay", label: "Stay: homestay, hotel or resort" },
  { value: "food", label: "Food: kitchen or restaurant" },
  { value: "experience", label: "Experience: boat trips, water sports, tours" },
  { value: "shop", label: "Shop: local produce or crafts" },
];

export const APPLICATION_FIELDS = [
  "businessName", "partnerType", "contactName", "area", "address", "mapsUrl", "phoneWhatsapp", "phoneCall",
  "tagline", "summary", "body", "highlights", "roomCount", "ac", "priceFrom",
] as const;
export type ApplicationField = (typeof APPLICATION_FIELDS)[number];
export type ApplicationForm = Partial<Record<ApplicationField, string>>;

const MAX_RAW = 4000;

/** Known fields only, as trimmed strings of bounded length: safe to store as a draft. */
export function readForm(get: (name: string) => unknown): ApplicationForm {
  const out: ApplicationForm = {};
  for (const f of APPLICATION_FIELDS) {
    const v = get(f);
    // Browsers send line breaks in a textarea as CRLF; the listing page splits paragraphs on LF.
    if (typeof v === "string" && v.trim()) out[f] = v.replace(/\r\n?/g, "\n").trim().slice(0, MAX_RAW);
  }
  return out;
}

const text = (label: string, min: number, max: number) =>
  z.string({ required_error: `Add ${label}.` }).min(min, `Add ${label}${min > 1 ? ` (at least ${min} characters)` : ""}.`).max(max, `Keep this under ${max} characters.`);
const phone = z.string().transform((v, ctx) => {
  const p = normalizePhone(v);
  if (!p) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Enter a valid phone number, for example 98765 43210." });
  return p ?? z.NEVER;
});

/** Only Google Maps links: this becomes a public link on the listing. */
function isMapsUrl(v: string): boolean {
  try {
    const u = new URL(v);
    if (u.protocol !== "https:" || u.username || u.port) return false;
    if (u.hostname === "maps.app.goo.gl") return true;
    return /^(www\.|maps\.)?google\.(com|co\.in)$/.test(u.hostname) && (u.hostname.startsWith("maps.") || u.pathname.startsWith("/maps"));
  } catch {
    return false;
  }
}

const schema = z.object({
  businessName: text("the business name", 3, 80).refine((v) => slugify(v).length >= 3, "Write the name in English letters too; it becomes the web address."),
  partnerType: z.enum(["stay", "food", "shop", "experience"], { message: "Choose the kind of business." }),
  contactName: text("your name", 2, 80),
  area: text("the village or area", 2, 60),
  address: z.string().max(300, "Keep this under 300 characters.").default(""),
  mapsUrl: z.string().refine(isMapsUrl, "Paste a Google Maps link that starts with https://").optional(),
  phoneWhatsapp: z.string({ required_error: "Add a WhatsApp number." }).pipe(phone),
  phoneCall: phone.optional(),
  tagline: text("one line about the place", 5, 90),
  summary: text("a short description", 40, 400),
  body: z.string().max(2000, "Keep this under 2000 characters.").default(""),
  highlights: z.string().default("")
    .transform((v) => v.split("\n").map((s) => s.trim()).filter(Boolean))
    .pipe(z.array(z.string().max(60, "Keep each highlight under 60 characters.")).max(6, "Up to 6 highlights.")),
  roomCount: z.coerce.number({ message: "Enter a number of rooms." }).int("Enter a whole number.").min(1, "Enter at least 1 room.").max(200, "Enter 200 rooms or fewer.").optional(),
  ac: z.enum(["ac", "non_ac", "mixed"], { message: "Choose one." }).optional(),
  priceFrom: z.string().regex(/^\d{1,6}(\.\d{1,2})?$/, "Enter rupees, for example 2500.").optional(),
});

export interface ApplicationDetails {
  businessName: string; partnerType: PartnerType; contactName: string; area: string; address: string; mapsUrl?: string;
  phoneWhatsapp: string; phoneCall?: string; tagline: string; summary: string; body: string; highlights: string[];
  roomCount?: number; ac?: AcKind; /** Rupees, as typed. */ priceFrom?: string;
}
export type FieldErrors = Partial<Record<ApplicationField, string>>;

/** Full check, on submit and again on approval. Room facts are dropped for anything that is not a stay. */
export function checkApplication(form: ApplicationForm): { ok: true; details: ApplicationDetails } | { ok: false; errors: FieldErrors } {
  const r = schema.safeParse(forType(form, form.partnerType));
  return r.success ? { ok: true, details: r.data } : { ok: false, errors: fieldErrors(r.error) };
}

const forType = (form: ApplicationForm, type?: string) => (type === "stay" ? form : { ...form, roomCount: undefined, ac: undefined });

function fieldErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const i of error.issues) errors[i.path[0] as ApplicationField] ??= i.message;
  return errors;
}

/** What a Partner may change on its live listing. The name and kind were approved, so they stay as they are. */
const listingSchema = schema.omit({ businessName: true, partnerType: true, contactName: true, address: true });
export type ListingDetails = z.infer<typeof listingSchema>;

export function checkListing(form: ApplicationForm, type: PartnerType): { ok: true; details: ListingDetails } | { ok: false; errors: FieldErrors } {
  const r = listingSchema.safeParse(forType(form, type));
  return r.success ? { ok: true, details: r.data } : { ok: false, errors: fieldErrors(r.error) };
}

export type ListingContent = Pick<Listing, "area" | "mapsUrl" | "phoneWhatsapp" | "phoneCall" | "tagline" | "summary" | "body" | "highlights" | "roomCount" | "ac" | "priceFrom">;

/** A live listing as the form shows it. */
export function listingToForm(l: ListingContent): ApplicationForm {
  const values: ApplicationForm = {
    area: l.area, mapsUrl: l.mapsUrl ?? "", phoneWhatsapp: l.phoneWhatsapp ?? "", phoneCall: l.phoneCall ?? "", tagline: l.tagline, summary: l.summary, body: l.body,
    highlights: l.highlights.join("\n"), roomCount: l.roomCount?.toString() ?? "", ac: l.ac ?? "",
    priceFrom: l.priceFrom == null ? "" : paiseToRupeesString(l.priceFrom).replace(/\.00$/, ""),
  };
  return readForm((f) => values[f as ApplicationField]);
}

export function slugify(name: string): string {
  return name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-").slice(0, 60).replace(/^-+|-+$/g, "");
}

/** First free slug: name, name-2, name-3… */
export function freeSlug(name: string, taken: Iterable<string>): string {
  const base = slugify(name);
  const used = new Set(taken);
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}
