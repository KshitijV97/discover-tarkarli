import "server-only";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { hasConsole, roleAt, type Access } from "@/lib/auth/access";
import type { UserRole } from "./platform-users-repo";
import { loadAccess } from "./platform-staff-auth";
import { resolvePartner } from "./partner-context";

export interface SessionUser {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
  role: UserRole;
  /** May open /console. From the token, so it can lag a membership change until the next sign-in. */
  console?: boolean;
}

/** A signed-in user with access read fresh from the database (memberships, platform flag). */
export interface StaffSessionUser extends SessionUser {
  platformAdmin: boolean;
  access: Access;
}

/** Current user or null. Never throws (auth misconfiguration → signed out). */
export async function getSessionUser(): Promise<SessionUser | null> {
  try {
    const s = await auth();
    if (!s?.user?.id) return null;
    return { id: s.user.id, name: s.user.name ?? null, email: s.user.email ?? null, image: s.user.image ?? null, role: s.user.role, console: s.user.console === true };
  } catch (err) {
    // Let Next.js's dynamic-rendering signal through (it is thrown, not an error).
    if ((err as { digest?: string }).digest === "DYNAMIC_SERVER_USAGE") throw err;
    console.error("[auth] session lookup failed", err);
    return null;
  }
}

export async function requireUser(next = "/account"): Promise<SessionUser> {
  const u = await getSessionUser();
  if (!u) redirect(`/signin?callbackUrl=${encodeURIComponent(next)}`);
  return u;
}

/**
 * The signed-in user with their role at the Partner this site serves, checked against the database
 * on every call, so removing a membership or the platform flag takes effect at once. A deleted
 * account is refused like a guest (not sent to /signin, which would bounce a still-valid cookie straight back).
 */
async function withAccess(next: string): Promise<StaffSessionUser> {
  const u = await requireUser(next);
  const access = await loadAccess(u.id);
  if (!access) redirect("/account?denied=1");
  return { ...u, role: roleAt(access, await resolvePartner()), console: hasConsole(access), platformAdmin: access.platformAdmin, access };
}

export async function requireStaff(next = "/admin"): Promise<StaffSessionUser> {
  const u = await withAccess(next);
  if (u.role !== "staff" && u.role !== "admin") redirect("/account?denied=1");
  return u;
}

/** Admin-only (settings changes). Staff get a redirect to /account. */
export async function requireAdmin(next = "/admin"): Promise<StaffSessionUser> {
  const u = await withAccess(next);
  if (u.role !== "admin") redirect("/account?denied=1");
  return u;
}

/** Cross-Partner controls (hiding a Partner): platform admins only, not a Partner's own owner. */
export async function requirePlatformAdmin(next = "/admin"): Promise<StaffSessionUser> {
  const u = await withAccess(next);
  if (!u.platformAdmin) redirect("/account?denied=1");
  return u;
}

/** The Partner console: platform admins and anyone with a Partner membership. */
export async function requireConsole(next = "/console"): Promise<StaffSessionUser> {
  const u = await withAccess(next);
  if (!u.console) redirect("/account?denied=1");
  return u;
}

/** Anyone who works at this one Partner, or a platform admin. */
export async function requirePartnerMember(partnerId: string | null, next: string): Promise<StaffSessionUser> {
  const u = await withAccess(next);
  if (!u.platformAdmin && (!partnerId || roleAt(u.access, partnerId) === "guest")) redirect("/account?denied=1");
  return u;
}

/** Owner of this one Partner, or a platform admin. A null id (no such Partner) is refused for everyone but platform admins. */
export async function requirePartnerOwner(partnerId: string | null, next: string): Promise<StaffSessionUser> {
  const u = await withAccess(next);
  if (!u.platformAdmin && (!partnerId || roleAt(u.access, partnerId) !== "admin")) redirect("/account?denied=1");
  return u;
}
