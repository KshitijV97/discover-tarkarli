// The owner's off switch from a terminal: list, hide or list a Partner on discovertarkarli.com.
//   npm run partner:status -- list
//   npm run partner:status -- off dada-vengurlekars-beach-house
//   npm run partner:status -- on  dada-vengurlekars-beach-house
// Uses DATABASE_URL from the environment or .env.local. Point DATABASE_URL at production to change production.
// Hiding deletes nothing; the same change is made by the /admin/partners page and is recorded in admin_audit_log.
import postgres from "postgres";
import { loadEnv } from "./env.mjs";

loadEnv();
const [cmd, slug] = process.argv.slice(2);
if (!process.env.DATABASE_URL || !["list", "on", "off"].includes(cmd) || (cmd !== "list" && !slug)) {
  console.error("usage: npm run partner:status -- list | on <slug> | off <slug>   (needs DATABASE_URL)");
  process.exit(2);
}
const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false, onnotice: () => {} });
try {
  if (cmd === "list") {
    const rows = await sql`select slug, name, status from partners order by created_at, name`;
    for (const r of rows) console.log(`${r.status.padEnd(10)} ${r.slug}  (${r.name})`);
  } else {
    const status = cmd === "on" ? "active" : "suspended";
    const changed = await sql.begin(async (tx) => {
      const [p] = await tx`select id, status from partners where slug = ${slug} for update`;
      if (!p) throw new Error(`No partner with slug "${slug}"`);
      if (p.status === status) return false;
      await tx`update partners set status = ${status} where id = ${p.id}`;
      await tx`insert into admin_audit_log (partner_id, actor_email, action, entity, entity_id, detail)
               values (${p.id}, 'cli', 'partner.status', 'partner', ${slug}, ${tx.json({ from: p.status, to: status })})`;
      return true;
    });
    console.log(changed ? `${slug} is now ${status}` : `${slug} was already ${status}`);
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await sql.end();
}
