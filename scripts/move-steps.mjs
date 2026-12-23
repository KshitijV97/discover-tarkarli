// The checks around scripts/move-region.mjs, used by the owner's runbook for the move to Mumbai (ADR 035).
// Never prints an address with a password, a key or anyone's details, and never writes to the old project.
//   node scripts/move-steps.mjs <save|check-old|safe|snapshot|compare|finish> <project folder>
// Remove both scripts once the old projects are closed down.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import postgres from "postgres";

const [mode, root] = process.argv.slice(2);
const file = path.join(root, ".env.move.local");
const seen = path.join(root, ".env.move-tokyo.local"); // counts and hashes only
const SITE = process.env.MOVE_SITE ?? "https://discovertarkarli.com";
const stop = (msg) => { console.error(`STOP: ${msg}`); process.exit(1); };
const read = (f) => Object.fromEntries((fs.existsSync(f) ? fs.readFileSync(f, "utf8") : "").split("\n")
  .map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")]));
const write = (f, text) => { fs.writeFileSync(`${f}.new`, text, { mode: 0o600 }); fs.renameSync(`${f}.new`, f); };
const lines = (o) => Object.entries(o).map(([k, v]) => `${k}=${v}\n`).join("");
/** Changes only the named lines of an env file. */
const patch = (f, o) => {
  const kept = (fs.existsSync(f) ? fs.readFileSync(f, "utf8") : "").split("\n").filter((l) => !(l.match(/^\s*([A-Z0-9_]+)\s*=/)?.[1] in o));
  write(f, `${kept.join("\n").trimEnd()}\n${lines(o)}`.trimStart());
};
const parse = (s, what) => { try { return new URL(s); } catch { return stop(`${what} is not a valid address. Go back and enter it again.`); } };
const connect = (url) => postgres(url, { max: 1, prepare: false, connect_timeout: 15, onnotice: () => {} });

const prints = async (sql) => sql.begin("isolation level repeatable read read only", async (tx) => {
  await tx`set local timezone = 'UTC'`;
  const tables = await tx`select table_name as t from information_schema.tables where table_schema = current_schema() and table_type = 'BASE TABLE' order by 1`;
  const out = {};
  for (const { t } of tables) {
    const rows = await tx.unsafe(`select x::text as r from "${t}" x order by 1`);
    out[t] = `${rows.length}:${crypto.createHash("sha256").update(rows.map((r) => r.r).join("\n")).digest("hex")}`;
  }
  return out;
});

const modes = {
  save() {
    const have = read(file);
    if (!have.NEW_DB_PASSWORD) stop("the new database password is missing. Run the password step again.");
    const live = read(path.join(root, ".env.production.local"));
    const local = read(path.join(root, ".env.local"));
    const old = {
      OLD_DATABASE_URL: have.OLD_DATABASE_URL ?? live.DATABASE_URL,
      OLD_SUPABASE_URL: have.OLD_SUPABASE_URL ?? local.SUPABASE_URL,
      OLD_SUPABASE_SERVICE_ROLE_KEY: have.OLD_SUPABASE_SERVICE_ROLE_KEY ?? local.SUPABASE_SERVICE_ROLE_KEY,
    };
    for (const [k, v] of Object.entries(old)) if (!v) stop(`${k.replace("OLD_", "")} is missing from this Mac's settings files. Tell the agent.`);
    if (!parse(old.OLD_DATABASE_URL, "The saved Tokyo database address").hostname.includes("ap-northeast-1")) stop("the saved live database is not the Tokyo one. Tell the agent.");

    // The dashboard shows [YOUR-PASSWORD] in the address; the real one was made on this Mac.
    const raw = (process.env.NEW_DB_URI ?? "").replace(/\s/g, "").replace(/^(postgres(?:ql)?:\/\/[^:@/]+)(?::.*)?@(?=[^@]+$)/, "$1@");
    const db = parse(raw, "The database address");
    const ref = db.username.match(/^postgres\.([a-z]{20})$/)?.[1];
    if (!ref || !/^aws-\d+-ap-south-1\.pooler\.supabase\.com$/.test(db.hostname)) stop("that is not a pooler address of a project in Mumbai (ap-south-1). Check the region and that you chose Transaction pooler.");
    if (db.port !== "6543") stop("that is not the Transaction pooler address: it ends in :6543/postgres.");
    db.password = have.NEW_DB_PASSWORD;
    const key = (process.env.NEW_SUPABASE_KEY ?? "").replace(/\s/g, "");
    if (key.startsWith("eyJ")) {
      let claims = {};
      try { claims = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString()); } catch { /* refused below */ }
      if (claims.ref !== ref || claims.role !== "service_role") stop("that key is not the service_role key of the new project.");
    } else if (!key.startsWith("sb_secret_")) stop("that is not a secret key: it starts with sb_secret_.");
    const url = `https://${ref}.supabase.co`;
    write(file, lines({
      NEW_DB_PASSWORD: have.NEW_DB_PASSWORD, ...old,
      DATABASE_URL: db.href, // for the migrations
      NEW_DATABASE_URL: db.href, NEW_SUPABASE_URL: url, NEW_SUPABASE_SERVICE_ROLE_KEY: key,
      NEW_MEDIA_BASE_URL: `${url}/storage/v1/object/public/site-photos/site`,
    }));
    console.log(`saved, new project ${ref} in Mumbai`);
  },

  /** The saved Tokyo address must be the database behind the live site: compare room ids. */
  async "check-old"(env) {
    const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    const res = await fetch(`${SITE}/api/availability?checkIn=${day(200)}&checkOut=${day(201)}`, { signal: AbortSignal.timeout(20_000) });
    const live = (await res.json()).availableRoomIds ?? [];
    if (!live.length) stop("the live site returned no rooms to compare with. Tell the agent.");
    const sql = connect(env.OLD_DATABASE_URL);
    try {
      const ids = new Set((await sql`select id::text as id from rooms`).map((r) => r.id));
      if (!live.every((id) => ids.has(id))) stop("the saved Tokyo database is not the one the live site uses. Tell the agent.");
      console.log(`the live site uses the saved Tokyo database (${live.length} rooms match)`);
    } finally { await sql.end(); }
  },

  /** Overwriting Mumbai is safe only while it holds nothing that Tokyo lacks. */
  async safe(env) {
    const [from, to] = [connect(env.OLD_DATABASE_URL), connect(env.NEW_DATABASE_URL)];
    try {
      for (const t of ["bookings", "users", "partner_applications", "payments"]) {
        const old = new Set((await from.unsafe(`select id::text as id from "${t}"`)).map((r) => r.id));
        const extra = (await to.unsafe(`select id::text as id from "${t}"`)).filter((r) => !old.has(r.id)).length;
        if (extra) stop(`Mumbai already has ${extra} new rows in ${t}. Copying again would erase them. Tell the agent.`);
      }
      console.log("safe to copy: Mumbai holds nothing new");
    } finally { await Promise.all([from.end(), to.end()]); }
  },

  async snapshot(env) {
    const sql = connect(env.OLD_DATABASE_URL);
    try { write(seen, JSON.stringify(await prints(sql))); console.log("noted what Tokyo holds"); } finally { await sql.end(); }
  },

  /** After the switch: did anything reach Tokyo after the copy? */
  async compare(env) {
    if (!fs.existsSync(seen)) stop("the note of what Tokyo held is missing. Tell the agent.");
    const before = JSON.parse(fs.readFileSync(seen, "utf8"));
    const sql = connect(env.OLD_DATABASE_URL);
    let now;
    try { now = await prints(sql); } finally { await sql.end(); }
    const changed = Object.keys(now).filter((t) => now[t] !== before[t]);
    const minor = ["usage_events", "auth_challenges"]; // button taps and half-finished sign-ins
    const major = changed.filter((t) => !minor.includes(t));
    if (changed.length > major.length) console.log(`only counted taps or sign-in attempts were missed: ${changed.filter((t) => minor.includes(t)).join(", ")}`);
    if (major.length) stop(`Tokyo changed after the copy in: ${major.join(", ")}. The site is fine, but tell the agent now so these rows can be moved.`);
    console.log("nothing was left behind in Tokyo");
  },

  finish(env) {
    patch(path.join(root, ".env.production.local"), { DATABASE_URL: env.NEW_DATABASE_URL });
    patch(path.join(root, ".env.local"), { SUPABASE_URL: env.NEW_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: env.NEW_SUPABASE_SERVICE_ROLE_KEY });
    console.log("this Mac now points at Mumbai");
  },
};

if (!Object.hasOwn(modes, mode) || !root) stop("unknown command");
try { await modes[mode](read(file)); } catch (err) { stop(`${mode} failed: ${err?.code ?? ""} ${err?.name ?? "error"}`.trim()); }
