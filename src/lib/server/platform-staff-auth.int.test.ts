import { beforeAll, describe, expect, it } from "vitest";
import { setupTestDb } from "@/test/integration/harness";
import { createInvite } from "../../../scripts/lib/invite.mjs";
import { totpAt, TOTP_PERIOD_MS } from "@/lib/auth/totp";
import { hashToken } from "@/lib/auth/tokens";
import { roleAt } from "@/lib/auth/access";
import {
  confirmInvite, consumeChallenge, createChallenge, deletePasskey, getInvite, listPasskeys, loadAccess,
  listConsolePartners, MAX_LIVE_CHALLENGES, savePasskey, StaffAuthError, verifyTotpSignIn,
} from "./platform-staff-auth";

const t = setupTestDb();
const P1 = "00000000-0000-4000-8000-000000000001";
const P2 = "00000000-0000-4000-8000-000000000002";
const T0 = new Date("2026-12-11T10:00:00Z");
const later = (ms: number) => new Date(T0.getTime() + ms);

beforeAll(() => {
  process.env.AUTH_SECRET = "integration-only-auth-secret-0123456789";
});

/** Invite, open the link, confirm the first code: the state an account is in after setup. */
async function enrolled(email = "owner@gtr.test", opts: { partnerSlug?: string; role?: "owner" | "staff"; platformAdmin?: boolean } = { partnerSlug: "golden-tide-retreat", role: "owner" }) {
  const inv = await createInvite(t.sql, { email, createdBy: "cli", now: T0, ...opts });
  const setup = await getInvite(inv.token, T0);
  if (!setup) throw new Error("invite not found");
  await confirmInvite(inv.token, totpAt(setup.secret, T0.getTime()), T0);
  return { ...inv, secret: setup.secret };
}

describe("setup links (scripts/lib/invite.mjs + getInvite/confirmInvite)", () => {
  it("[sanity] TC-STF-30 an invite creates the user and membership and stores only the token's hash", async () => {
    const inv = await createInvite(t.sql, { email: "Owner@GTR.test", name: "GTR Owner", partnerSlug: "golden-tide-retreat", role: "owner", createdBy: "cli", now: T0 });
    const [u] = await t.sql`select email, name, is_platform_admin from users where id = ${inv.userId}`;
    expect(u).toMatchObject({ email: "owner@gtr.test", name: "GTR Owner", is_platform_admin: false });
    const m = await t.sql`select partner_id, role from partner_memberships where user_id = ${inv.userId}`;
    expect(m).toEqual([{ partner_id: P1, role: "owner" }]);
    const rows = await t.sql`select token_hash, expires_at from auth_invites where user_id = ${inv.userId}`;
    expect(rows).toHaveLength(1);
    expect(rows[0].token_hash).toBe(hashToken(inv.token));
    expect(new Date(rows[0].expires_at).toISOString()).toBe("2026-12-12T10:00:00.000Z");
  });

  it("TC-STF-31 an invite needs a Partner and role, or the platform-admin flag, and a known Partner", async () => {
    await expect(createInvite(t.sql, { email: "a@b.test", createdBy: "cli", now: T0 })).rejects.toThrow(/partner|platform/i);
    await expect(createInvite(t.sql, { email: "a@b.test", partnerSlug: "nope", role: "owner", createdBy: "cli", now: T0 })).rejects.toThrow(/nope/);
    await expect(createInvite(t.sql, { email: "not-an-email", platformAdmin: true, createdBy: "cli", now: T0 })).rejects.toThrow(/email/i);
  });

  it("[sanity] TC-STF-32 the QR secret stays the same across visits, and the link dies when it expires", async () => {
    const inv = await createInvite(t.sql, { email: "staff@gtr.test", partnerSlug: "golden-tide-retreat", role: "staff", createdBy: "cli", now: T0 });
    const a = await getInvite(inv.token, T0);
    const b = await getInvite(inv.token, later(60_000));
    expect(a?.secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(b?.secret).toBe(a?.secret);
    expect(a?.email).toBe("staff@gtr.test");
    const [row] = await t.sql`select pending_secret_enc from auth_invites where user_id = ${inv.userId}`;
    expect(row.pending_secret_enc).not.toContain(a!.secret);
    expect(await getInvite(inv.token, later(24 * 3600_000 + 1))).toBeNull();
    expect(await getInvite("not-a-token", T0)).toBeNull();
  });

  it("[sanity] TC-STF-33 a wrong code does not finish setup; the right one does, once", async () => {
    const inv = await createInvite(t.sql, { email: "owner@gtr.test", partnerSlug: "golden-tide-retreat", role: "owner", createdBy: "cli", now: T0 });
    const setup = (await getInvite(inv.token, T0))!;
    await expect(confirmInvite(inv.token, "000000" === totpAt(setup.secret, T0.getTime()) ? "111111" : "000000", T0)).rejects.toBeInstanceOf(StaffAuthError);
    const user = await confirmInvite(inv.token, totpAt(setup.secret, T0.getTime()), T0);
    expect(user.email).toBe("owner@gtr.test");
    const [totp] = await t.sql`select secret_enc from user_totp where user_id = ${inv.userId}`;
    expect(totp.secret_enc).not.toContain(setup.secret);
    expect(await getInvite(inv.token, T0)).toBeNull();
    await expect(confirmInvite(inv.token, totpAt(setup.secret, later(TOTP_PERIOD_MS).getTime()), later(TOTP_PERIOD_MS))).rejects.toBeInstanceOf(StaffAuthError);
  });

  it("TC-STF-34 a new invite replaces older unused ones, and re-enrolling replaces the old authenticator", async () => {
    const first = await enrolled();
    const again = await createInvite(t.sql, { email: "owner@gtr.test", partnerSlug: "golden-tide-retreat", role: "owner", createdBy: "cli", now: later(60_000) });
    const unused = await createInvite(t.sql, { email: "owner@gtr.test", partnerSlug: "golden-tide-retreat", role: "owner", createdBy: "cli", now: later(61_000) });
    expect(await getInvite(again.token, later(62_000))).toBeNull(); // superseded
    const setup = (await getInvite(unused.token, later(62_000)))!;
    expect(setup.secret).not.toBe(first.secret);
    await confirmInvite(unused.token, totpAt(setup.secret, later(62_000).getTime()), later(62_000));
    expect(await verifyTotpSignIn("owner@gtr.test", totpAt(first.secret, later(120_000).getTime()), later(120_000))).toBeNull();
    expect(await verifyTotpSignIn("owner@gtr.test", totpAt(setup.secret, later(120_000).getTime()), later(120_000))).not.toBeNull();
  });
});

describe("TOTP sign-in", () => {
  it("[sanity] TC-STF-35 the right code signs in; the same code cannot be used twice; the next one works", async () => {
    const { secret, userId } = await enrolled();
    const t1 = later(TOTP_PERIOD_MS);
    const user = await verifyTotpSignIn(" Owner@GTR.test ", totpAt(secret, t1.getTime()), t1);
    expect(user?.id).toBe(userId);
    expect(await verifyTotpSignIn("owner@gtr.test", totpAt(secret, t1.getTime()), t1)).toBeNull();
    const t2 = later(2 * TOTP_PERIOD_MS);
    expect((await verifyTotpSignIn("owner@gtr.test", totpAt(secret, t2.getTime()), t2))?.id).toBe(userId);
    const [u] = await t.sql`select last_login_at from users where id = ${userId}`;
    expect(u.last_login_at).not.toBeNull();
  });

  it("[sanity] TC-STF-36 five wrong codes lock code sign-in for 15 minutes, even with the right code", async () => {
    const { secret } = await enrolled();
    const wrong = (now: Date) => (totpAt(secret, now.getTime()) === "000000" ? "111111" : "000000");
    for (let i = 0; i < 5; i++) {
      const at = later(TOTP_PERIOD_MS * 2 + i);
      expect(await verifyTotpSignIn("owner@gtr.test", wrong(at), at)).toBeNull();
    }
    const locked = later(TOTP_PERIOD_MS * 3);
    await expect(verifyTotpSignIn("owner@gtr.test", totpAt(secret, locked.getTime()), locked)).rejects.toMatchObject({ code: "locked" });
    const after = later(TOTP_PERIOD_MS * 3 + 16 * 60_000);
    expect(await verifyTotpSignIn("owner@gtr.test", totpAt(secret, after.getTime()), after)).not.toBeNull();
  });

  it("TC-STF-37 unknown emails and accounts without an authenticator get null, not an error", async () => {
    expect(await verifyTotpSignIn("nobody@gtr.test", "123456", T0)).toBeNull();
    await createInvite(t.sql, { email: "pending@gtr.test", partnerSlug: "golden-tide-retreat", role: "staff", createdBy: "cli", now: T0 });
    expect(await verifyTotpSignIn("pending@gtr.test", "123456", T0)).toBeNull();
  });
});

describe("access from memberships", () => {
  it("[sanity] TC-STF-38 memberships and the platform flag decide the role per Partner, read fresh each time", async () => {
    const gtr = await enrolled("owner@gtr.test", { partnerSlug: "golden-tide-retreat", role: "owner" });
    const dada = await enrolled("owner@dada.test", { partnerSlug: "dada-vengurlekars-beach-house", role: "owner" });
    const plat = await enrolled("admin@platform.test", { platformAdmin: true });

    const a = (await loadAccess(gtr.userId))!;
    expect([roleAt(a, P1), roleAt(a, P2)]).toEqual(["admin", "guest"]);
    const d = (await loadAccess(dada.userId))!;
    expect([roleAt(d, P1), roleAt(d, P2)]).toEqual(["guest", "admin"]);
    const p = (await loadAccess(plat.userId))!;
    expect(p.platformAdmin).toBe(true);
    expect([roleAt(p, P1), roleAt(p, P2)]).toEqual(["admin", "admin"]);

    await t.sql`delete from partner_memberships where user_id = ${gtr.userId}`;
    expect(roleAt((await loadAccess(gtr.userId))!, P1)).toBe("guest");
    expect(await loadAccess("00000000-0000-4000-8000-0000000000ff")).toBeNull();
  });
});

describe("console", () => {
  it("[sanity] TC-STF-41 a member sees only their Partners; a platform admin sees all; page views, and WhatsApp and call taps, count from the last 30 days", async () => {
    const dada = await enrolled("owner@dada.test", { partnerSlug: "dada-vengurlekars-beach-house", role: "owner" });
    const plat = await enrolled("admin@platform.test", { platformAdmin: true });
    const day = 86_400_000;
    await t.sql`insert into usage_events (partner_id, meter, channel, occurred_at, dedupe_key) values
      (${P2}, 'enquiry_click', 'whatsapp', ${later(-day)}, 'k1'),
      (${P2}, 'enquiry_click', 'call', ${later(-2 * day)}, 'k2'),
      (${P2}, 'enquiry_click', 'maps', ${later(-day)}, 'k3'),
      (${P2}, 'enquiry_click', 'whatsapp', ${later(-31 * day)}, 'k4'),
      (${P1}, 'enquiry_click', 'whatsapp', ${later(-day)}, 'k5'),
      (${P2}, 'listing_view', 'page', ${later(-day)}, 'k6'),
      (${P2}, 'listing_view', 'page', ${later(-3 * day)}, 'k7'),
      (${P2}, 'listing_view', 'page', ${later(-4 * day)}, 'k8'),
      (${P2}, 'listing_view', 'page', ${later(-31 * day)}, 'k9')`;

    const mine = await listConsolePartners((await loadAccess(dada.userId))!, T0);
    expect(mine.map((p) => [p.slug, p.role, p.taps30d, p.views30d])).toEqual([["dada-vengurlekars-beach-house", "owner", 2, 3]]);
    const all = await listConsolePartners((await loadAccess(plat.userId))!, T0);
    expect(all.map((p) => [p.slug, p.role])).toEqual([["golden-tide-retreat", "platform"], ["dada-vengurlekars-beach-house", "platform"], ["hotel-vedansh", "platform"]]);
    expect(await listConsolePartners({ platformAdmin: false, envRole: "guest", memberships: [] }, T0)).toEqual([]);
  });
});

describe("passkey storage and challenges", () => {
  it("[sanity] TC-STF-39 a challenge can be used once, for its own purpose, before it expires", async () => {
    const c = await createChallenge("login", null, "https://discovertarkarli.com", T0);
    expect(await consumeChallenge(c.id, "register", T0)).toBeNull();
    expect(await consumeChallenge(c.id, "login", T0)).toEqual({ challenge: c.challenge, userId: null, origin: "https://discovertarkarli.com" });
    expect(await consumeChallenge(c.id, "login", T0)).toBeNull();
    const old = await createChallenge("login", null, "http://localhost:3000", T0);
    expect(await consumeChallenge(old.id, "login", later(5 * 60_000 + 1))).toBeNull();
    expect(await consumeChallenge("not-a-uuid", "login", T0)).toBeNull();
  });

  it("TC-STF-42 a flood of challenges is capped; expired ones do not count", async () => {
    await t.sql`insert into auth_challenges (challenge, purpose, origin, expires_at)
                select 'c' || g, 'login', 'https://x.test', ${later(60_000)} from generate_series(1, ${MAX_LIVE_CHALLENGES}) g`;
    await expect(createChallenge("login", null, "https://x.test", T0)).rejects.toBeInstanceOf(StaffAuthError);
    expect((await createChallenge("login", null, "https://x.test", later(61_000))).challenge).toBeTruthy();
  });

  it("[sanity] TC-STF-40 passkeys are listed and removed only for their own user", async () => {
    const a = await enrolled("owner@gtr.test");
    const b = await enrolled("owner@dada.test", { partnerSlug: "dada-vengurlekars-beach-house", role: "owner" });
    await savePasskey({ id: "cred-a", userId: a.userId, publicKey: new Uint8Array([1, 2, 3]), counter: 0, transports: ["internal"], deviceType: "multiDevice", backedUp: true, name: "iPhone" });
    expect((await listPasskeys(a.userId)).map((p) => p.name)).toEqual(["iPhone"]);
    expect(await listPasskeys(b.userId)).toEqual([]);
    expect(await deletePasskey(b.userId, "cred-a")).toBe(false);
    expect(await deletePasskey(a.userId, "cred-a")).toBe(true);
    expect(await listPasskeys(a.userId)).toEqual([]);
  });
});
