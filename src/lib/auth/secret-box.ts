import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

/**
 * AES-256-GCM sealing for small secrets kept in the database (TOTP seeds). A copied
 * database alone does not reveal them; the key is derived from AUTH_SECRET (ADR 028),
 * so rotating AUTH_SECRET means re-enrolling authenticator apps. Pure: the key is passed in.
 */
const VERSION = "v1";

export function deriveKey(authSecret: string, purpose: string): Buffer {
  if (!authSecret || authSecret.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters");
  return Buffer.from(hkdfSync("sha256", authSecret, "discover-tarkarli", purpose, 32));
}

export function sealSecret(plain: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [VERSION, iv.toString("base64url"), ct.toString("base64url"), cipher.getAuthTag().toString("base64url")].join(".");
}

export function openSecret(sealed: string, key: Buffer): string {
  const [version, iv, ct, tag] = sealed.split(".");
  if (version !== VERSION || !iv || !ct || !tag) throw new Error("Unknown sealed secret format");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ct, "base64url")), decipher.final()]).toString("utf8");
}
