import "server-only";

/**
 * Golden Tide Retreat, Partner #1: the fixed id from migration 0007. This is the ONE place app code
 * names it. Until plan 03 resolves the Partner from the host or path, every request is Partner #1.
 */
export const DEFAULT_PARTNER_ID = "00000000-0000-4000-8000-000000000001";

/** Which Partner does this request serve? Plan 03 swaps in host and path resolution; callers stay the same. */
export async function resolvePartner(_request?: Request): Promise<string> {
  return DEFAULT_PARTNER_ID;
}

/**
 * Whose WhatsApp number did a guest write to? Today there is one number, shared by the Platform and
 * Golden Tide (ADR 037). Partners' own numbers come with plan 16 S7. Null: not a number of ours.
 */
export function partnerForWhatsappNumber(phoneNumberId: string): string | null {
  return phoneNumberId && phoneNumberId === process.env.WHATSAPP_PHONE_NUMBER_ID ? DEFAULT_PARTNER_ID : null;
}
