import { beforeAll, describe, expect, it } from "vitest";
import { setupTestDb } from "@/test/integration/harness";
import { getInvite, loadAccess } from "./platform-staff-auth";
import { upsertIdentityUser } from "./platform-users-repo";
import { invitePerson, listTeam, removeAccess, TeamError } from "./platform-team-repo";

const t = setupTestDb();
const ACTOR = { id: "00000000-0000-4000-8000-0000000000ff", email: "boss@dt.test" };
const partner = (role: "owner" | "staff", slug = "hotel-vedansh") => ({ kind: "partner", slug, role }) as const;

beforeAll(() => { process.env.AUTH_SECRET = "integration-only-auth-secret-0123456789"; });

const idOf = async (email: string) => (await t.sql`select id from users where email = ${email}`)[0].id as string;

describe("team invites from the console", () => {
  it("[sanity] TC-STF-53 an invite gives access, makes a working link and is audited", async () => {
    const { token, place } = await invitePerson({ email: "v@dt.test", name: "V", access: partner("owner") }, ACTOR.email);
    expect(place).toBe("Hotel Vedansh");
    expect((await getInvite(token))?.email).toBe("v@dt.test");
    const [m] = await listTeam();
    expect(m).toMatchObject({ email: "v@dt.test", platformAdmin: false, memberships: [{ slug: "hotel-vedansh", role: "owner" }], methods: { google: false, authenticator: false, passkeys: 0 } });
    expect(m.inviteOpenUntil).toBeInstanceOf(Date);
    const [a] = await t.sql`select actor_email, action from admin_audit_log`;
    expect(a).toMatchObject({ actor_email: ACTOR.email, action: "auth.invite" });
  });

  it("[sanity] TC-STF-54 someone invited who then uses Google with that email gets the same access", async () => {
    await invitePerson({ email: "g@dt.test", access: partner("staff") }, ACTOR.email);
    const u = await upsertIdentityUser({ provider: "google", providerAccountId: "g-1", email: "G@dt.test", emailVerified: true });
    expect((await loadAccess(u.id))?.memberships).toMatchObject([{ role: "staff" }]);
    expect((await listTeam())[0].methods.google).toBe(true);
  });

  it("TC-STF-55 guests are not listed, and an unknown Partner is refused", async () => {
    await upsertIdentityUser({ provider: "google", providerAccountId: "g-2", email: "guest@dt.test", emailVerified: true });
    expect(await listTeam()).toEqual([]);
    await expect(invitePerson({ email: "x@dt.test", access: partner("owner", "nope") }, ACTOR.email)).rejects.toThrow(TeamError);
  });

  it("[sanity] TC-STF-56 removing the last access works at once and closes the unused link", async () => {
    const { token } = await invitePerson({ email: "r@dt.test", access: partner("owner") }, ACTOR.email);
    await removeAccess(await idOf("r@dt.test"), { kind: "partner", slug: "hotel-vedansh" }, ACTOR);
    expect((await loadAccess(await idOf("r@dt.test")))?.memberships).toEqual([]);
    expect(await getInvite(token)).toBeNull();
    expect(await t.sql`select 1 from admin_audit_log where action = 'auth.remove'`).toHaveLength(1);
  });

  it("TC-STF-57 other access, and its link, survive a removal; nobody can remove their own platform access", async () => {
    await invitePerson({ email: "p@dt.test", access: { kind: "platform" } }, ACTOR.email);
    const { token } = await invitePerson({ email: "p@dt.test", access: partner("owner") }, ACTOR.email);
    const id = await idOf("p@dt.test");
    await removeAccess(id, { kind: "partner", slug: "hotel-vedansh" }, ACTOR);
    expect((await loadAccess(id))?.platformAdmin).toBe(true);
    expect(await getInvite(token)).not.toBeNull();
    await expect(removeAccess(id, { kind: "platform" }, { id, email: "p@dt.test" })).rejects.toThrow(/your own/);
    await removeAccess(id, { kind: "platform" }, ACTOR);
    expect((await loadAccess(id))?.platformAdmin).toBe(false);
  });
});
