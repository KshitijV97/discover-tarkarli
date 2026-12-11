import { describe, expect, it } from "vitest";
import { deriveKey, openSecret, sealSecret } from "./secret-box";
import { accessFrom, afterFailure, hasConsole, isLocked, roleAt, SIGNIN_POLICY } from "./access";
import { hashToken } from "./tokens";

const P1 = "00000000-0000-4000-8000-000000000001";
const P2 = "00000000-0000-4000-8000-000000000002";

describe("secret box (TOTP secrets at rest)", () => {
  const key = deriveKey("test-auth-secret-0123456789abcdef", "totp-secret-v1");

  it("[sanity] TC-STF-10 seal then open returns the secret; each seal differs", () => {
    const a = sealSecret("JBSWY3DPEHPK3PXP", key);
    const b = sealSecret("JBSWY3DPEHPK3PXP", key);
    expect(a).not.toBe(b);
    expect(a).not.toContain("JBSWY3DPEHPK3PXP");
    expect(openSecret(a, key)).toBe("JBSWY3DPEHPK3PXP");
  });

  it("TC-STF-11 opening with another key or a tampered value throws", () => {
    const sealed = sealSecret("JBSWY3DPEHPK3PXP", key);
    expect(() => openSecret(sealed, deriveKey("another-secret-0123456789abcdef!", "totp-secret-v1"))).toThrow();
    expect(() => openSecret(sealed, deriveKey("test-auth-secret-0123456789abcdef", "other-purpose"))).toThrow();
    const parts = sealed.split(".");
    parts[2] = parts[2].slice(0, -2) + (parts[2].endsWith("A") ? "BB" : "AA");
    expect(() => openSecret(parts.join("."), key)).toThrow();
    expect(() => openSecret("v0.x.y.z", key)).toThrow();
  });

  it("TC-STF-12 deriveKey refuses a short secret", () => {
    expect(() => deriveKey("short", "totp-secret-v1")).toThrow();
  });
});

describe("access: roles from memberships", () => {
  it("[sanity] TC-STF-13 owner is admin and staff is staff at their own Partner only", () => {
    const a = accessFrom({ isPlatformAdmin: false, role: "guest" }, [{ partnerId: P1, role: "owner" }, { partnerId: P2, role: "staff" }]);
    expect(roleAt(a, P1)).toBe("admin");
    expect(roleAt(a, P2)).toBe("staff");
    expect(roleAt(a, "00000000-0000-4000-8000-000000000003")).toBe("guest");
  });

  it("[sanity] TC-STF-14 a platform admin is admin everywhere; an ADMIN_EMAILS admin counts as platform admin", () => {
    expect(roleAt(accessFrom({ isPlatformAdmin: true, role: "guest" }, []), P2)).toBe("admin");
    const legacy = accessFrom({ isPlatformAdmin: false, role: "admin" }, []);
    expect(legacy.platformAdmin).toBe(true);
    expect(roleAt(legacy, P1)).toBe("admin");
  });

  it("TC-STF-15 an allow-list staff role still applies (Google sign-in), and a membership can raise it", () => {
    const staff = accessFrom({ isPlatformAdmin: false, role: "staff" }, []);
    expect(roleAt(staff, P1)).toBe("staff");
    expect(roleAt(accessFrom({ isPlatformAdmin: false, role: "staff" }, [{ partnerId: P1, role: "owner" }]), P1)).toBe("admin");
  });

  it("TC-STF-16 the console is for platform admins and Partner members, not plain guests", () => {
    expect(hasConsole(accessFrom({ isPlatformAdmin: false, role: "guest" }, []))).toBe(false);
    expect(hasConsole(accessFrom({ isPlatformAdmin: false, role: "guest" }, [{ partnerId: P2, role: "owner" }]))).toBe(true);
    expect(hasConsole(accessFrom({ isPlatformAdmin: true, role: "guest" }, []))).toBe(true);
  });
});

describe("sign-in lockout", () => {
  const now = new Date("2026-12-11T10:00:00Z");

  it("[sanity] TC-STF-17 locks after the fifth failure in a row, for 15 minutes, then resets the count", () => {
    let failures = 0;
    let lockedUntil: Date | null = null;
    for (let i = 1; i < SIGNIN_POLICY.maxFailures; i++) {
      ({ failures, lockedUntil } = afterFailure(failures, now));
      expect(lockedUntil).toBeNull();
    }
    ({ failures, lockedUntil } = afterFailure(failures, now));
    expect(failures).toBe(0);
    expect(lockedUntil?.toISOString()).toBe("2026-12-11T10:15:00.000Z");
  });

  it("TC-STF-18 isLocked is true until the lock time passes", () => {
    const until = new Date("2026-12-11T10:15:00Z");
    expect(isLocked(until, now)).toBe(true);
    expect(isLocked(until, new Date("2026-12-11T10:15:01Z"))).toBe(false);
    expect(isLocked(null, now)).toBe(false);
  });
});

describe("invite tokens", () => {
  it("[sanity] TC-STF-19 only a SHA-256 hash of the link token is stored, and it is stable", () => {
    const token = "Zm9vYmFyYmF6cXV4cXV1eGNvcmdlZ3JhdWx0Z2FycGx5";
    expect(hashToken(token)).toBe(hashToken(token));
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(token)).not.toContain(token);
    expect(hashToken(token + "x")).not.toBe(hashToken(token));
  });
});
