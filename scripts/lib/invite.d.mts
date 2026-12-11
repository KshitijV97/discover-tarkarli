import type { Sql } from "postgres";

export const INVITE_TTL_HOURS: number;
export function createInvite(
  sql: Sql<any>,
  o: { email: string; name?: string; partnerSlug?: string; role?: "owner" | "staff"; platformAdmin?: boolean; createdBy: string; now?: Date },
): Promise<{ token: string; userId: string; expiresAt: Date }>;
