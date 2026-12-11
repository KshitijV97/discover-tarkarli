import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Time-based one-time passwords (RFC 4226 HOTP, RFC 6238 TOTP), SHA-1, 30-second steps:
 * the settings every authenticator app (Google Authenticator, Microsoft Authenticator,
 * 1Password, Authy) uses by default. Pure: no I/O, the clock is passed in.
 */
export const TOTP_PERIOD_MS = 30_000;
export const TOTP_DIGITS = 6;

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

/** Accepts lower case, spaces and `=` padding (people type keys in by hand). */
export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[\s=]/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = ALPHABET.indexOf(ch);
    if (idx < 0) throw new Error("Invalid base32 character");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** A new 160-bit secret, base32 (32 characters), as RFC 4226 recommends. */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

export function hotp(secret: Uint8Array, counter: number, digits = TOTP_DIGITS): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const mac = createHmac("sha1", secret).update(msg).digest();
  const offset = mac[mac.length - 1] & 0x0f;
  const bin = ((mac[offset] & 0x7f) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3];
  return String(bin % 10 ** digits).padStart(digits, "0");
}

export const totpStep = (nowMs: number) => Math.floor(nowMs / TOTP_PERIOD_MS);

export function totpAt(secretB32: string, nowMs: number, digits = TOTP_DIGITS): string {
  return hotp(base32Decode(secretB32), totpStep(nowMs), digits);
}

/**
 * Check `code` against the step at `nowMs` and one step either side (clock drift).
 * Returns the matched step, or null. A step at or before `afterStep` is refused, so a code
 * that was already used to sign in cannot be used again.
 */
export function verifyTotp(secretB32: string, code: string, nowMs: number, opts: { afterStep?: number; window?: number } = {}): number | null {
  const typed = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(typed)) return null;
  const secret = base32Decode(secretB32);
  const window = opts.window ?? 1;
  const current = totpStep(nowMs);
  let matched: number | null = null;
  // Check every candidate (no early exit) so timing does not reveal which step matched.
  for (let step = current - window; step <= current + window; step++) {
    const ok = timingSafeEqual(Buffer.from(hotp(secret, step)), Buffer.from(typed));
    if (ok && matched === null && (opts.afterStep === undefined || step > opts.afterStep)) matched = step;
  }
  return matched;
}

/** The `otpauth://` link an authenticator app reads from the QR code. */
export function otpauthUri(o: { secret: string; issuer: string; account: string }): string {
  const label = encodeURIComponent(`${o.issuer}:${o.account}`);
  const q = new URLSearchParams({ secret: o.secret, issuer: o.issuer, algorithm: "SHA1", digits: String(TOTP_DIGITS), period: String(TOTP_PERIOD_MS / 1000) });
  return `otpauth://totp/${label}?${q.toString()}`;
}
