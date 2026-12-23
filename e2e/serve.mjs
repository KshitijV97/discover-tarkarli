// Starts the app for Playwright on a throwaway database.
//
// 1. Postgres: E2E_DATABASE_URL (CI sets it to a service container) or, locally,
//    a throwaway Postgres 16 via embedded-postgres on port 54331 (no Docker).
// 2. Drops and recreates the database `golden_tide_e2e`, applies every
//    migration, seeds it and adds the E2E users (e2e/fixtures.mjs).
// 3. Builds into .next-e2e (unless E2E_NO_BUILD=1) and runs `next start`.
//
// Safety: it never reads DATABASE_URL from your env files, refuses non-local
// hosts, and blanks every payment and messaging credential, so a test run can
// never charge a card or message a real guest even if .env.local has live keys.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import postgres from "postgres";
import { startFakeStorage } from "./fake-storage.mjs";
import { E2E_DB_NAME as DB, E2E_ENV, E2E_PG_PORT as PG_PORT, E2E_PORT, E2E_USERS, e2eDatabaseUrls } from "./fixtures.mjs";


const portOpen = (port) =>
  new Promise((resolve) => {
    const s = net.connect(port, "127.0.0.1");
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });

let stopPg;
const { server: baseUrl, db: DATABASE_URL } = e2eDatabaseUrls();
if (!process.env.E2E_DATABASE_URL) {
  if (!(await portOpen(PG_PORT))) {
    const { default: EmbeddedPostgres } = await import("embedded-postgres");
    const dir = path.resolve(".cache/pg-e2e");
    const pg = new EmbeddedPostgres({ databaseDir: dir, port: PG_PORT, user: "postgres", password: "postgres", persistent: true, onLog: () => {}, onError: () => {} });
    if (!fs.existsSync(path.join(dir, "PG_VERSION"))) await pg.initialise();
    await pg.start();
    stopPg = () => pg.stop();
  }
}
const host = new URL(baseUrl).hostname;
if (!["localhost", "127.0.0.1", "::1"].includes(host)) {
  throw new Error(`Refusing to run E2E against non-local database host "${host}".`);
}

// Fresh database every run.
const admin = postgres(baseUrl, { max: 1, onnotice: () => {} });
await admin.unsafe(`drop database if exists ${DB} with (force)`);
await admin.unsafe(`create database ${DB}`);
await admin.end();

// Next.js still loads your .env files into the app under test. Every credential-looking key
// in them must be overridden by E2E_ENV, or the run stops: a new provider key added to
// .env.local but not to e2e/fixtures.mjs would otherwise go live in tests. Names only, never values.
const SECRET_LIKE = /(TOKEN|SECRET|KEY|PASSWORD|PASS|SID|DSN|WEBHOOK|_AUTH|AUTH_|API|_ID$|_FROM$|PROVIDER)/;
const SAFE = new Set(["DATABASE_URL", "DATABASE_POOL_MAX"]); // DATABASE_URL is replaced below
const unguarded = [".env", ".env.local", ".env.production", ".env.production.local"]
  .filter((f) => fs.existsSync(f))
  .flatMap((f) => fs.readFileSync(f, "utf8").split("\n").map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=/)?.[1]).filter(Boolean))
  .filter((k) => SECRET_LIKE.test(k) && !SAFE.has(k) && !(k in E2E_ENV));
if (unguarded.length) {
  console.error(`E2E refused: these keys in your .env files are not blanked in e2e/fixtures.mjs (E2E_ENV): ${[...new Set(unguarded)].join(", ")}`);
  process.exit(1);
}

const env = { ...process.env, ...E2E_ENV, DATABASE_URL, NEXT_DIST_DIR: ".next-e2e", NEXT_TELEMETRY_DISABLED: "1" };
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { env, stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
run("node", ["scripts/migrate.mjs"]);
run("node", ["scripts/seed.mjs"]);

const sql = postgres(DATABASE_URL, { max: 1, onnotice: () => {} });
for (const u of Object.values(E2E_USERS)) {
  await sql`insert into users (id, email, email_verified_at, name, role)
            values (${u.id}, ${u.email}, now(), ${u.name}, ${u.role})`;
}
await sql.end();

if (process.env.E2E_NO_BUILD !== "1") run("npx", ["next", "build"]);

const photos = await startFakeStorage();
const server = spawn("npx", ["next", "start", "-p", String(E2E_PORT)], { env, stdio: "inherit" });
const shutdown = async () => {
  server.kill("SIGTERM");
  photos.close();
  await stopPg?.();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
server.on("exit", async (code) => { photos.close(); await stopPg?.(); process.exit(code ?? 0); });
