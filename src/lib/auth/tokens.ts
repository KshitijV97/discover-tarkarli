import { createHash } from "node:crypto";

/**
 * One-time setup links carry 256 random bits (made by scripts/lib/invite.mjs); the database keeps
 * only this SHA-256 hash, so a copied database cannot be used to finish someone's setup.
 */
export const hashToken = (token: string) => createHash("sha256").update(token, "utf8").digest("hex");
