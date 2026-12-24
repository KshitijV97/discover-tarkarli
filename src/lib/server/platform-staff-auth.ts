import "server-only";
import { db } from "./db";
import { accessFrom, afterFailure, isLocked, type Access, type Membership, type MembershipRole } from "@/lib/auth/access";
import type { PartnerType } from "@/lib/listings";
import type { UserRole } from "@/lib/auth/roles";
import { deriveKey, openSecret, sealSecret } from "@/lib/auth/secret-box";
import { generateTotpSecret, verifyTotp } from "@/lib/auth/totp";
import { hashToken } from "@/lib/auth/tokens";

/**
 * Staff and Partner sign-in without Google (ADR 028): setup links, authenticator-app codes,
 * passkey storage, and memberships. Platform repo: these run before any Partner is known,
 * as the database owner, and are the only code that reads credential tables.
 */

export class StaffAuthError extends Error {
  constructor(public code: "invalid" | "locked" | "expired", message: string) {
    super(message);
  }
}

export interface StaffUser { id: string; email: string | null; name: string | null }

const key = () => deriveKey(process.env.AUTH_SECRET ?? "", "totp-secret-v1");
const CHALLENGE_TTL_MS = 5 * 60_000;
/** Live challenges allowed at once. Login options need no sign-in, so this bounds a flood; real use is a handful. */
export const MAX_LIVE_CHALLENGES = 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ---------------------------------------------------------------------------- access

/** Platform flag, allow-list role and memberships, read fresh so a removed membership takes effect at once. */
export async function loadAccess(userId: string): Promise<(Access & StaffUser) | null> {
  if (!UUID.test(userId)) return null;
  const sql = db();
  const [u] = await sql<{ id: string; email: string | null; name: string | null; role: UserRole; is_platform_admin: boolean }[]>`
    select id, email, name, role, is_platform_admin from users where id = ${userId}`;
  if (!u) return null;
  const ms = await sql<{ partner_id: string; role: MembershipRole }[]>`
    select partner_id, role from partner_memberships where user_id = ${userId} order by created_at`;
  const memberships: Membership[] = ms.map((m) => ({ partnerId: m.partner_id, role: m.role }));
  return { id: u.id, email: u.email, name: u.name, ...accessFrom({ isPlatformAdmin: u.is_platform_admin, role: u.role }, memberships) };
}

export interface ConsolePartner { id: string; slug: string; name: string; partnerType: PartnerType; status: string; listingStatus: string | null; role: MembershipRole | "platform"; taps30d: number; views30d: number }

/** The Partners this person may look after, with their listing state and last 30 days of page views, and WhatsApp and call taps. */
export async function listConsolePartners(access: Access, now = new Date()): Promise<ConsolePartner[]> {
  const ids = access.platformAdmin ? null : access.memberships.map((m) => m.partnerId);
  if (ids && ids.length === 0) return [];
  const since = new Date(now.getTime() - 30 * 86_400_000);
  const rows = await db()<{ id: string; slug: string; name: string; partner_type: PartnerType; status: string; listing_status: string | null; taps: number; views: number }[]>`
    select p.id, p.slug, p.name, p.partner_type, p.status, l.status as listing_status,
           (select count(*)::int from usage_events u where u.partner_id = p.id and u.meter = 'enquiry_click' and u.channel in ('whatsapp', 'call') and u.occurred_at >= ${since}) as taps,
           (select count(*)::int from usage_events u where u.partner_id = p.id and u.meter = 'listing_view' and u.occurred_at >= ${since}) as views
    from partners p left join listings l on l.partner_id = p.id
    where ${ids === null} or p.id = any(${ids ?? []}::uuid[])
    order by l.sort_order nulls last, p.created_at, p.name`;
  return rows.map((r) => ({
    id: r.id, slug: r.slug, name: r.name, partnerType: r.partner_type, status: r.status, listingStatus: r.listing_status, taps30d: r.taps, views30d: r.views,
    role: access.memberships.find((m) => m.partnerId === r.id)?.role ?? "platform",
  }));
}

// ---------------------------------------------------------------------------- setup links

/**
 * Open a setup link. Returns the account and the authenticator secret to show as a QR code; the
 * secret is made on the first visit and kept (sealed) so reloading shows the same code. Opening the
 * link changes nothing else, so link previews in chat apps cannot use it up.
 */
export async function getInvite(token: string, now = new Date()): Promise<{ email: string; name: string | null; secret: string } | null> {
  return db().begin(async (tx) => {
    const [row] = await tx<{ id: string; pending_secret_enc: string | null; email: string; name: string | null }[]>`
      select i.id, i.pending_secret_enc, u.email, u.name from auth_invites i join users u on u.id = i.user_id
      where i.token_hash = ${hashToken(token)} and i.used_at is null and i.expires_at > ${now} for update of i`;
    if (!row) return null;
    let secret: string;
    if (row.pending_secret_enc) secret = openSecret(row.pending_secret_enc, key());
    else {
      secret = generateTotpSecret();
      await tx`update auth_invites set pending_secret_enc = ${sealSecret(secret, key())} where id = ${row.id}`;
    }
    return { email: row.email, name: row.name, secret };
  });
}

/** Finish setup with the first code from the app: saves the authenticator (replacing any old one) and closes the link. */
export async function confirmInvite(token: string, code: string, now = new Date()): Promise<StaffUser> {
  return db().begin(async (tx) => {
    const [row] = await tx<{ id: string; user_id: string; pending_secret_enc: string | null }[]>`
      select id, user_id, pending_secret_enc from auth_invites
      where token_hash = ${hashToken(token)} and used_at is null and expires_at > ${now} for update`;
    if (!row || !row.pending_secret_enc) throw new StaffAuthError("expired", "This setup link has expired or was already used.");
    const sealed = row.pending_secret_enc;
    const step = verifyTotp(openSecret(sealed, key()), code, now.getTime());
    if (step === null) throw new StaffAuthError("invalid", "That code didn't match. Check the time on your phone and try the newest code.");
    await tx`insert into user_totp (user_id, secret_enc, last_step, confirmed_at) values (${row.user_id}, ${sealed}, ${step}, ${now})
             on conflict (user_id) do update set secret_enc = excluded.secret_enc, last_step = excluded.last_step, confirmed_at = excluded.confirmed_at`;
    await tx`update auth_invites set used_at = ${now} where id = ${row.id}`;
    const [u] = await tx<StaffUser[]>`update users set failed_signins = 0, locked_until = null where id = ${row.user_id} returning id, email, name`;
    return u;
  });
}

// ---------------------------------------------------------------------------- TOTP sign-in

/**
 * Email plus the current authenticator code. Null for a wrong code, an unknown email or an account
 * without an authenticator (all look the same to the caller). Throws `locked` after too many wrong codes.
 * Each code works once: the step used is stored and older or equal steps are refused.
 */
export async function verifyTotpSignIn(email: string, code: string, now = new Date()): Promise<StaffUser | null> {
  const addr = email.trim().toLowerCase();
  if (!addr) return null;
  return db().begin(async (tx) => {
    const [row] = await tx<{ id: string; email: string; name: string | null; failed_signins: number; locked_until: Date | null; secret_enc: string; last_step: string }[]>`
      select u.id, u.email, u.name, u.failed_signins, u.locked_until, t.secret_enc, t.last_step
      from users u join user_totp t on t.user_id = u.id where u.email = ${addr} for update of u, t`;
    if (!row) return null;
    if (isLocked(row.locked_until, now)) throw new StaffAuthError("locked", "Too many wrong codes. Code sign-in is paused for 15 minutes; a passkey still works.");
    const step = verifyTotp(openSecret(row.secret_enc, key()), code, now.getTime(), { afterStep: Number(row.last_step) });
    if (step === null) {
      const next = afterFailure(row.failed_signins, now);
      await tx`update users set failed_signins = ${next.failures}, locked_until = ${next.lockedUntil} where id = ${row.id}`;
      return null;
    }
    await tx`update user_totp set last_step = ${step} where user_id = ${row.id}`;
    await tx`update users set failed_signins = 0, locked_until = null, last_login_at = ${now} where id = ${row.id}`;
    return { id: row.id, email: row.email, name: row.name };
  });
}

// ---------------------------------------------------------------------------- passkeys

export async function createChallenge(purpose: "register" | "login", userId: string | null, origin: string, now = new Date(), challenge?: string): Promise<{ id: string; challenge: string }> {
  const value = challenge ?? Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
  const sql = db();
  await sql`delete from auth_challenges where expires_at < ${now}`; // housekeeping, cheap: the table stays tiny
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from auth_challenges`;
  if (n >= MAX_LIVE_CHALLENGES) throw new StaffAuthError("invalid", "Too many sign-in attempts right now. Please try again in a few minutes.");
  const [row] = await sql<{ id: string }[]>`
    insert into auth_challenges (challenge, purpose, user_id, origin, expires_at) values (${value}, ${purpose}, ${userId}, ${origin}, ${new Date(now.getTime() + CHALLENGE_TTL_MS)})
    returning id`;
  return { id: row.id, challenge: value };
}

/** Take a challenge out of the table: it works once, for its own purpose, until it expires. */
export async function consumeChallenge(id: string, purpose: "register" | "login", now = new Date()): Promise<{ challenge: string; userId: string | null; origin: string } | null> {
  if (!UUID.test(id)) return null;
  const [row] = await db()<{ challenge: string; user_id: string | null; origin: string }[]>`
    delete from auth_challenges where id = ${id} and purpose = ${purpose} and expires_at > ${now} returning challenge, user_id, origin`;
  return row ? { challenge: row.challenge, userId: row.user_id, origin: row.origin } : null;
}

export interface StoredPasskey { id: string; userId: string; publicKey: Uint8Array; counter: number; transports: string[]; deviceType: string | null; backedUp: boolean; name: string }
export interface PasskeySummary { id: string; name: string; createdAt: Date; lastUsedAt: Date | null; backedUp: boolean }

export async function savePasskey(p: Omit<StoredPasskey, "deviceType"> & { deviceType?: string | null }): Promise<void> {
  await db()`insert into passkeys (id, user_id, public_key, counter, transports, device_type, backed_up, name)
             values (${p.id}, ${p.userId}, ${Buffer.from(p.publicKey)}, ${p.counter}, ${p.transports}, ${p.deviceType ?? null}, ${p.backedUp}, ${p.name})`;
}

export async function getPasskey(id: string): Promise<{ passkey: StoredPasskey; user: StaffUser } | null> {
  const [r] = await db()<{ id: string; user_id: string; public_key: Buffer; counter: string; transports: string[]; device_type: string | null; backed_up: boolean; name: string; email: string | null; user_name: string | null }[]>`
    select p.id, p.user_id, p.public_key, p.counter, p.transports, p.device_type, p.backed_up, p.name, u.email, u.name as user_name
    from passkeys p join users u on u.id = p.user_id where p.id = ${id}`;
  if (!r) return null;
  return {
    passkey: { id: r.id, userId: r.user_id, publicKey: new Uint8Array(r.public_key), counter: Number(r.counter), transports: r.transports, deviceType: r.device_type, backedUp: r.backed_up, name: r.name },
    user: { id: r.user_id, email: r.email, name: r.user_name },
  };
}

/** After a passkey sign-in: store the new counter and stamp the login. */
export async function markPasskeyUsed(id: string, userId: string, counter: number, now = new Date()): Promise<void> {
  const sql = db();
  await sql`update passkeys set counter = ${counter}, last_used_at = ${now} where id = ${id}`;
  await sql`update users set last_login_at = ${now} where id = ${userId}`;
}

export async function listPasskeys(userId: string): Promise<PasskeySummary[]> {
  const rows = await db()<{ id: string; name: string; created_at: Date; last_used_at: Date | null; backed_up: boolean }[]>`
    select id, name, created_at, last_used_at, backed_up from passkeys where user_id = ${userId} order by created_at`;
  return rows.map((r) => ({ id: r.id, name: r.name, createdAt: r.created_at, lastUsedAt: r.last_used_at, backedUp: r.backed_up }));
}

/** Remove one of your own passkeys. Returns false when it is not yours (or does not exist). */
export async function deletePasskey(userId: string, id: string): Promise<boolean> {
  const rows = await db()`delete from passkeys where id = ${id} and user_id = ${userId} returning id`;
  return rows.length > 0;
}
