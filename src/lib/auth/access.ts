import type { UserRole } from "./roles";

/**
 * Who may do what, from Partner memberships (pure). A membership ties a user to one Partner as
 * `owner` (runs it: settings, rooms, menu) or `staff` (day-to-day bookings). A platform admin
 * runs discovertarkarli.com itself and is admin at every Partner. Roles from the env allow-lists
 * (Google sign-in) still count: ADMIN_EMAILS means platform admin, STAFF_EMAILS means staff.
 */
export type MembershipRole = "owner" | "staff";
export interface Membership { partnerId: string; role: MembershipRole }
export interface Access { platformAdmin: boolean; envRole: UserRole; memberships: Membership[] }

export function accessFrom(user: { isPlatformAdmin: boolean; role: UserRole }, memberships: Membership[]): Access {
  return { platformAdmin: user.isPlatformAdmin || user.role === "admin", envRole: user.role, memberships };
}

/** The role this person has at one Partner: the highest of platform admin, membership and allow-list. */
export function roleAt(a: Access, partnerId: string): UserRole {
  if (a.platformAdmin) return "admin";
  const m = a.memberships.find((x) => x.partnerId === partnerId);
  if (m?.role === "owner") return "admin";
  if (m?.role === "staff" || a.envRole === "staff") return "staff";
  return "guest";
}

export const hasConsole = (a: Access) => a.platformAdmin || a.memberships.length > 0;

/** Consecutive wrong codes before an account is locked, and for how long. */
export const SIGNIN_POLICY = { maxFailures: 5, lockMinutes: 15 } as const;

export function afterFailure(failures: number, now: Date): { failures: number; lockedUntil: Date | null } {
  const next = failures + 1;
  if (next < SIGNIN_POLICY.maxFailures) return { failures: next, lockedUntil: null };
  return { failures: 0, lockedUntil: new Date(now.getTime() + SIGNIN_POLICY.lockMinutes * 60_000) };
}

export const isLocked = (lockedUntil: Date | null, now: Date) => !!lockedUntil && lockedUntil.getTime() > now.getTime();
