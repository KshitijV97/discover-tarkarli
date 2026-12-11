// Create (or re-issue) a one-time setup link for a staff, Partner or platform-admin account.
// Shared by `npm run auth:invite`, the E2E server and the integration tests, so all three do the same thing.
// Only the SHA-256 of the token is stored; the token itself goes in the link and nowhere else.
import { createHash, randomBytes } from "node:crypto";

export const INVITE_TTL_HOURS = 24;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * @param {import("postgres").Sql} sql  a client connected as the database owner (not app_partner)
 * @param {{ email: string, name?: string, partnerSlug?: string, role?: "owner" | "staff", platformAdmin?: boolean, createdBy: string, now?: Date }} o
 * @returns {Promise<{ token: string, userId: string, expiresAt: Date }>}
 */
export async function createInvite(sql, o) {
  const email = String(o.email ?? "").trim().toLowerCase();
  if (!EMAIL.test(email)) throw new Error(`"${o.email}" is not an email address`);
  if (!o.platformAdmin && !o.partnerSlug) throw new Error("Give a Partner (--partner <slug> --role owner|staff) or --platform-admin");
  if (o.partnerSlug && o.role !== "owner" && o.role !== "staff") throw new Error("--role must be owner or staff");
  const now = o.now ?? new Date();
  const expiresAt = new Date(now.getTime() + INVITE_TTL_HOURS * 3600_000);
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token, "utf8").digest("hex");

  const userId = await sql.begin(async (tx) => {
    let partnerId = null;
    if (o.partnerSlug) {
      const [p] = await tx`select id from partners where slug = ${o.partnerSlug}`;
      if (!p) throw new Error(`No Partner with slug "${o.partnerSlug}"`);
      partnerId = p.id;
    }
    const [user] = await tx`
      insert into users (email, name, is_platform_admin) values (${email}, ${o.name ?? null}, ${!!o.platformAdmin})
      on conflict (email) do update set
        name = coalesce(excluded.name, users.name),
        is_platform_admin = users.is_platform_admin or excluded.is_platform_admin
      returning id`;
    if (partnerId) {
      await tx`insert into partner_memberships (partner_id, user_id, role) values (${partnerId}, ${user.id}, ${o.role})
               on conflict (partner_id, user_id) do update set role = excluded.role`;
      await tx`insert into admin_audit_log (partner_id, actor_email, action, entity, entity_id, detail)
               values (${partnerId}, ${o.createdBy}, 'auth.invite', 'user', ${email}, ${tx.json({ role: o.role, platformAdmin: !!o.platformAdmin })})`;
    }
    // Only the newest link works: older unused ones for this person are closed.
    await tx`update auth_invites set used_at = ${now} where user_id = ${user.id} and used_at is null`;
    await tx`insert into auth_invites (token_hash, user_id, created_by, expires_at) values (${tokenHash}, ${user.id}, ${o.createdBy}, ${expiresAt})`;
    return user.id;
  });
  return { token, userId, expiresAt };
}
