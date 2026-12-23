// Moves the live data (database rows and photos) to a new Supabase project, for example Tokyo to Mumbai.
//
//   node scripts/move-region.mjs            # first copy, or a rehearsal
//   node scripts/move-region.mjs --replace  # copy again, overwriting what the new database holds
//
// Reads the old project and never writes to it. The new database must already have the same migrations.
// Needs OLD_DATABASE_URL, NEW_DATABASE_URL and, for photos, OLD_SUPABASE_URL, OLD_SUPABASE_SERVICE_ROLE_KEY,
// NEW_SUPABASE_URL and NEW_SUPABASE_SERVICE_ROLE_KEY. Prints table names and counts, never contents.
import postgres from "postgres";
import { copyDatabase } from "./lib/copy-database.mjs";
import { copyPhotos } from "./lib/copy-photos.mjs";

const need = (k) => { const v = process.env[k]; if (!v) { console.error(`${k} is not set`); process.exit(2); } return v; };
const [oldDb, newDb] = [need("OLD_DATABASE_URL"), need("NEW_DATABASE_URL")];
const from = { url: need("OLD_SUPABASE_URL"), key: need("OLD_SUPABASE_SERVICE_ROLE_KEY") };
const to = { url: need("NEW_SUPABASE_URL"), key: need("NEW_SUPABASE_SERVICE_ROLE_KEY") };
const origin = (u) => new URL(u).origin;
const who = (u) => { const x = new URL(u); return `${x.username}@${x.hostname}${x.pathname}`; }; // Supabase puts the project in the user name
if (who(oldDb) === who(newDb) || origin(from.url) === origin(to.url)) { console.error("Old and new are the same project. Nothing was changed."); process.exit(2); }

const connect = (url) => postgres(url, { max: 1, prepare: false, connect_timeout: 15, onnotice: () => {} });
const [source, target] = [connect(oldDb), connect(newDb)];
try {
  // Photos first, so the new database never points at files that are not there yet.
  console.log(`photos copied: ${await copyPhotos(from, to)}`);
  const report = await copyDatabase(source, target, { replace: process.argv.includes("--replace"), photosFrom: origin(from.url), photosTo: origin(to.url) });
  for (const r of report) console.log(`${String(r.rows).padStart(6)}  ${r.table}`);
  console.log("every table matches the old database");
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
} finally {
  await Promise.all([source.end(), target.end()]);
}
