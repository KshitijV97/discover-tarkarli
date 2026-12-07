import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { describe, expect, it, inject } from "vitest";

// Regression for the 2026-12 production outage: on PG16+, the role that creates `app_partner` is a
// member with ADMIN OPTION but no SET option, so a non-superuser host (Supabase) could not
// `set role app_partner`. Local Docker and CI connect as a superuser, which hid it.
// Everything runs in one transaction that is rolled back, with a renamed role, so nothing leaks.
const migration = (file: string) =>
  fs.readFileSync(path.resolve("db/migrations", file), "utf8").replaceAll("app_partner", "app_partner_grant_t");

// Only 0011's first block (create the role, grant it to the connecting user); the rest needs the app's tables.
const roleBlock = () => migration("0011_row_level_security.sql").match(/do \$\$[\s\S]*?end \$\$;/)![0];

class Rollback extends Error {}

describe("app_partner grant (migration 0012)", () => {
  it("[sanity] TC-TEN-17 a non-superuser that created the role can `set role` to it after migration 0012", async () => {
    const sql = postgres(inject("testDatabaseUrl"), { max: 1, onnotice: () => {} });
    const outcome: { before?: boolean; after?: boolean; again?: boolean } = {};
    try {
      await sql.begin(async (tx) => {
        const [{ v }] = await tx`select current_setting('server_version_num')::int as v`;
        if (v < 160000) throw new Rollback("skip"); // the SET option only exists on PG16+
        await tx.unsafe("create role gt_grant_creator nologin createrole");
        await tx.unsafe("set local role gt_grant_creator"); // a non-superuser, like the production user
        await tx.unsafe(roleBlock());
        const can = async () => (await tx`select pg_has_role(current_user, 'app_partner_grant_t', 'set') as ok`)[0].ok as boolean;
        outcome.before = await can(); // 0011 alone leaves the creator unable to set role
        await tx.unsafe(migration("0012_app_partner_set_option.sql"));
        outcome.after = await can();
        await tx.unsafe(migration("0012_app_partner_set_option.sql")); // idempotent
        outcome.again = await can();
        await tx.unsafe("set local role app_partner_grant_t"); // the exact statement withPartner runs
        throw new Rollback("done");
      });
    } catch (e) {
      if (!(e instanceof Rollback)) throw e;
    } finally {
      await sql.end();
    }
    if (outcome.before === undefined) return; // PG < 16
    expect(outcome).toEqual({ before: false, after: true, again: true });
  });
});
