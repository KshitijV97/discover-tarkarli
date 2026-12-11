import { describe, expect, it } from "vitest";
import { base32Decode, base32Encode, generateTotpSecret, hotp, otpauthUri, totpAt, verifyTotp } from "./totp";

// RFC 6238 appendix B: SHA-1 seed "12345678901234567890", 8-digit codes.
const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890", "ascii"));

describe("TOTP (RFC 4226 / 6238)", () => {
  it("[sanity] TC-STF-01 base32 round-trips and ignores spaces, case and padding", () => {
    const bytes = Buffer.from("hello, tarkarli!");
    const enc = base32Encode(bytes);
    expect(enc).toMatch(/^[A-Z2-7]+$/);
    expect(base32Decode(enc).equals(bytes)).toBe(true);
    expect(base32Decode(enc.toLowerCase().replace(/(.{4})/g, "$1 ") + "==").equals(bytes)).toBe(true);
    expect(() => base32Decode("ABC1")).toThrow();
  });

  it("TC-STF-02 HOTP matches the RFC 4226 test vectors", () => {
    const secret = Buffer.from("12345678901234567890", "ascii");
    const expected = ["755224", "287082", "359152", "969429", "338314", "254676", "287922", "162583", "399871", "520489"];
    expected.forEach((code, counter) => expect(hotp(secret, counter)).toBe(code));
  });

  it("[sanity] TC-STF-03 TOTP matches the RFC 6238 SHA-1 vectors", () => {
    const cases: Array<[number, string]> = [
      [59, "94287082"], [1111111109, "07081804"], [1111111111, "14050471"],
      [1234567890, "89005924"], [2000000000, "69279037"], [20000000000, "65353130"],
    ];
    for (const [t, code] of cases) expect(totpAt(RFC_SECRET, t * 1000, 8)).toBe(code);
  });

  it("[sanity] TC-STF-04 verify accepts the current step and one either side, and reports which step matched", () => {
    const now = 1_700_000_000_000;
    const step = Math.floor(now / 30_000);
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, now), now)).toBe(step);
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, now - 30_000), now)).toBe(step - 1);
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, now + 30_000), now)).toBe(step + 1);
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, now - 60_000), now)).toBeNull();
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, now + 60_000), now)).toBeNull();
  });

  it("[sanity] TC-STF-05 verify rejects a code at or before the last used step (no replay)", () => {
    const now = 1_700_000_000_000;
    const step = Math.floor(now / 30_000);
    const code = totpAt(RFC_SECRET, now);
    expect(verifyTotp(RFC_SECRET, code, now, { afterStep: step })).toBeNull();
    expect(verifyTotp(RFC_SECRET, code, now, { afterStep: step - 1 })).toBe(step);
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, now + 30_000), now, { afterStep: step })).toBe(step + 1);
  });

  it("TC-STF-06 verify rejects malformed input and tolerates a space in the middle", () => {
    const now = 1_700_000_000_000;
    const code = totpAt(RFC_SECRET, now);
    expect(verifyTotp(RFC_SECRET, `${code.slice(0, 3)} ${code.slice(3)}`, now)).not.toBeNull();
    for (const bad of ["", "12345", "1234567", "abcdef", "12345a"]) expect(verifyTotp(RFC_SECRET, bad, now)).toBeNull();
  });

  it("TC-STF-07 generated secrets are 160-bit base32 and differ every time", () => {
    const a = generateTotpSecret();
    const b = generateTotpSecret();
    expect(a).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Decode(a)).toHaveLength(20);
    expect(a).not.toBe(b);
  });

  it("TC-STF-08 otpauth URI carries issuer, account, secret and the defaults apps expect", () => {
    const uri = new URL(otpauthUri({ secret: "JBSWY3DPEHPK3PXP", issuer: "Discover Tarkarli", account: "owner@example.com" }));
    expect(uri.protocol).toBe("otpauth:");
    expect(uri.host).toBe("totp");
    expect(decodeURIComponent(uri.pathname)).toBe("/Discover Tarkarli:owner@example.com");
    expect(uri.searchParams.get("secret")).toBe("JBSWY3DPEHPK3PXP");
    expect(uri.searchParams.get("issuer")).toBe("Discover Tarkarli");
    expect(uri.searchParams.get("digits")).toBe("6");
    expect(uri.searchParams.get("period")).toBe("30");
  });
});
