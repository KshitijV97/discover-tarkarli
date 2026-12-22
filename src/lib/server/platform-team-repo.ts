import "server-only";
import { createInvite, INVITE_TTL_HOURS } from "../../../scripts/lib/invite.mjs";
import type { InviteInput } from "@/lib/auth/invite";
import type { MembershipRole } from "@/lib/auth/access";
import type { UserRole } from "@/lib/auth/roles";
import { writeAudit } from "./audit-repo";
import { db } from "./db";

/** Who can sign in to run things, across every Partner. Platform admins only (the caller checks). */

export { INVITE_TTL_HOURS };

export class TeamError extends Error {}

export interface TeamMember {
  id: string;
  email: string | null;
  name: string | null;
  platformAdmin: boolean;
  /** From ADMIN_EMAILS / STAFF_EMAILS; can only be changed there. */
  envRole: UserRole;
  memberships: { slug: string; partner: string; role: MembershipRole }[];
  methods: { google: boolean; authenticator: boolean; passkeys: number };
  inviteOpenUntil: Date | null;
  lastLoginAt: Date | null;
}

export async function listTeam(now = new Date()): Promise<TeamMember[]> {
  const rows = await db()<{
    id: string; email: string | null; name: string | null; is_platform_admin: boolean; role: UserRole; last_login_at: Date | null;
    memberships: TeamMember["memberships"]; google: boolean; totp: boolean; passkeys: number; invite_until: Date | null;
  }[]>`
    select u.id, u.email, u.name, u.is_platform_admin, u.role, u.last_login_at,
      coalesce((select json_agg(json_build_object('slug', p.slug, 'partner', p.name, 'role', m.role) order by p.name)
                from partner_memberships m join partners p on p.id = m.partner_id where m.user_id = u.id), '[]'::json) as memberships,
      exists (select 1 from user_identities i where i.user_id = u.id and i.provider = 'google') as google,
      exists (select 1 from user_totp t where t.user_id = u.id) as totp,
      (select count(*)::int from passkeys k where k.user_id = u.id) as passkeys,
      (select max(a.expires_at) from auth_invites a where a.user_id = u.id and a.used_at is null and a.expires_at > ${now}) as invite_until
    from users u
    where u.is_platform_admin or u.role <> 'guest' or exists (select 1 from partner_memberships m where m.user_id = u.id)
    order by (u.is_platform_admin or u.role = 'admin') desc, u.email`;
  return rows.map((r) => ({
    id: r.id, email: r.email, name: r.name, platformAdmin: r.is_platform_admin, envRole: r.role, memberships: r.memberships,
    methods: { google: r.google, authenticator: r.totp, passkeys: r.passkeys }, inviteOpenUntil: r.invite_until, lastLoginAt: r.last_login_at,
  }));
}

/** Give someone access and make their one-time setup link. The token is returned once and never stored. */
export async function invitePerson(input: InviteInput, actorEmail: string): Promise<{ token: string; expiresAt: Date; place: string }> {
  let place = "the platform team";
  if (input.access.kind === "partner") {
    const [p] = await db()<{ name: string }[]>`select name from partners where slug = ${input.access.slug}`;
    if (!p) throw new TeamError("That Partner no longer exists. Reload the page and try again.");
    place = p.name;
  }
  const { token, expiresAt } = await createInvite(db(), {
    email: input.email, name: input.name, createdBy: actorEmail,
    ...(input.access.kind === "platform" ? { platformAdmin: true } : { partnerSlug: input.access.slug, role: input.access.role }),
  });
  return { token, expiresAt, place };
}

/**
 * Take away one kind of access; it applies on the person's next page load. When nothing is left, unused
 * setup links are closed too. You cannot remove yourself, so there is always a platform admin.
 */
export async function removeAccess(userId: string, from: { kind: "platform" } | { kind: "partner"; slug: string }, actor: { id: string; email: string }): Promise<void> {
  if (from.kind === "platform" && userId === actor.id) throw new TeamError("You can't remove your own platform admin access. Ask another platform admin.");
  await db().begin(async (tx) => {
    const [u] = await tx<{ email: string | null }[]>`select email from users where id = ${userId} for update`;
    if (!u) return;
    if (from.kind === "platform") {
      await tx`update users set is_platform_admin = false where id = ${userId}`;
    } else {
      const [m] = await tx<{ partner_id: string; role: string }[]>`
        delete from partner_memberships m using partners p
        where p.id = m.partner_id and p.slug = ${from.slug} and m.user_id = ${userId} returning m.partner_id, m.role`;
      if (!m) return;
      await writeAudit({ partnerId: m.partner_id, actorEmail: actor.email, action: "auth.remove", entity: "user", entityId: u.email, detail: { role: m.role } }, tx);
    }
    await tx`
      update auth_invites set used_at = now() where user_id = ${userId} and used_at is null
        and not exists (select 1 from users where id = ${userId} and is_platform_admin)
        and not exists (select 1 from partner_memberships where user_id = ${userId})`;
  });
}
