import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

/** scripts/move-steps.mjs: what the owner types in is checked before anything uses it. */
const ref = "b".repeat(20);
const address = (region: string, port = 6543) => `postgresql://postgres.${ref}:[YOUR-PASSWORD]@aws-1-${region}.pooler.supabase.com:${port}/postgres`;
let dir: string;
const file = (n: string) => path.join(dir, n);
const run = (mode: string, env = {}) => {
  const r = spawnSync(process.execPath, ["scripts/move-steps.mjs", mode, dir], { encoding: "utf8", env: { ...process.env, ...env } });
  return { ok: r.status === 0, text: `${r.stdout}${r.stderr}` };
};

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "move-steps-"));
  fs.writeFileSync(file(".env.production.local"), `DATABASE_URL="postgresql://postgres.old:oldpw@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres"\nAUTH_GOOGLE_ID=keep\n`);
  fs.writeFileSync(file(".env.local"), "X=1\nSUPABASE_URL=https://old.supabase.co\nSUPABASE_SERVICE_ROLE_KEY=oldkey\n");
  fs.writeFileSync(file(".env.move.local"), "NEW_DB_PASSWORD=newpw\n");
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe("move steps", () => {
  it("TC-OPS-16 saves a Mumbai project, then points only the three named settings at it", () => {
    const saved = run("save", { NEW_DB_URI: address("ap-south-1"), NEW_SUPABASE_KEY: "sb_secret_x" });
    expect(saved.ok).toBe(true);
    expect(saved.text).not.toMatch(/newpw|oldpw|sb_secret/);
    const text = fs.readFileSync(file(".env.move.local"), "utf8");
    expect(text).toContain(`NEW_DATABASE_URL=postgresql://postgres.${ref}:newpw@aws-1-ap-south-1`);
    expect(text).toContain("OLD_SUPABASE_URL=https://old.supabase.co\n");
    expect(run("finish").ok).toBe(true);
    expect(fs.readFileSync(file(".env.production.local"), "utf8")).toMatch(/^AUTH_GOOGLE_ID=keep\nDATABASE_URL=.*ap-south-1/);
    expect(fs.readFileSync(file(".env.local"), "utf8")).toBe(`X=1\nSUPABASE_URL=https://${ref}.supabase.co\nSUPABASE_SERVICE_ROLE_KEY=sb_secret_x\n`);
  });

  it.each([
    ["another region", address("ap-southeast-1"), "sb_secret_x", "Mumbai"],
    ["another pooler", address("ap-south-1", 5432), "sb_secret_x", "6543"],
    ["not an address", "hello", "sb_secret_x", "not a valid address"],
    ["a public key", address("ap-south-1"), "sb_publishable_x", "not a secret key"],
  ])("TC-OPS-17 refuses %s and saves nothing", (_, NEW_DB_URI, NEW_SUPABASE_KEY, reason) => {
    expect(run("save", { NEW_DB_URI, NEW_SUPABASE_KEY })).toMatchObject({ ok: false, text: expect.stringContaining(reason) });
    expect(fs.readFileSync(file(".env.move.local"), "utf8")).toBe("NEW_DB_PASSWORD=newpw\n");
  });
});
