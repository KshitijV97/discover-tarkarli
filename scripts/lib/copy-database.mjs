// Copies all app data from one Postgres to another that already has the same migrations.
// Everything lands in one transaction on the target, and is compared row for row before it is kept.
import { finished } from "node:stream/promises";

const KEEP = "schema_migrations"; // the target has its own

const columns = async (sql) => {
  const rows = await sql`
    select c.table_name as "table", c.column_name as "column", c.is_identity = 'YES' as identity, c.is_generated = 'ALWAYS' as generated
    from information_schema.columns c join information_schema.tables t using (table_schema, table_name)
    where c.table_schema = current_schema() and t.table_type = 'BASE TABLE' and c.table_name <> ${KEEP}
    order by c.table_name, c.column_name`;
  return Object.groupBy(rows, (r) => r.table);
};

const fingerprint = async (sql, table, cols) =>
  (await sql.unsafe(`select count(*)::int as n, coalesce(md5(string_agg(r, '|' order by r)), '') as hash from (select row(${cols})::text as r from ${table}) x`))[0];

export async function copyDatabase(source, target, { replace = false, photosFrom, photosTo } = {}) {
  const [from, to] = [await columns(source), await columns(target)];
  const shape = (t) => (t ?? []).map((c) => c.column).join();
  const different = [...new Set([...Object.keys(from), ...Object.keys(to)])].filter((t) => shape(from[t]) !== shape(to[t]));
  if (different.length) throw new Error(`The two databases differ in: ${different.join(", ")}. Run the migrations on both first. Nothing was changed.`);

  const tables = Object.keys(from);
  const list = (t) => from[t].filter((c) => !c.generated).map((c) => `"${c.column}"`).join(", ");
  const report = [];
  await source.begin("isolation level repeatable read read only", async (src) => {
    await src`set local timezone = 'UTC'`;
    await target.begin(async (dst) => {
      await dst`set local timezone = 'UTC'`;
      const [{ n }] = await dst`select (select count(*) from bookings)::int + (select count(*) from users)::int as n`;
      if (n > 0 && !replace) throw new Error("The new database already holds bookings or people. Pass --replace to overwrite it. Nothing was changed.");
      await dst`set local session_replication_role = replica`; // no triggers or foreign-key order while loading
      await dst.unsafe(`truncate ${tables.map((t) => `"${t}"`).join(", ")} restart identity cascade`);
      for (const t of tables) {
        const chunks = [];
        for await (const c of await src.unsafe(`copy (select ${list(t)} from "${t}") to stdout`).readable()) chunks.push(c);
        const into = await dst.unsafe(`copy "${t}" (${list(t)}) from stdin`).writable();
        into.end(Buffer.concat(chunks));
        await finished(into);
        const [a, b] = [await fingerprint(src, `"${t}"`, list(t)), await fingerprint(dst, `"${t}"`, list(t))];
        if (a.n !== b.n || a.hash !== b.hash) throw new Error(`Table ${t} did not copy exactly. Nothing was changed.`);
        report.push({ table: t, rows: b.n });
        for (const c of from[t].filter((x) => x.identity)) {
          await dst.unsafe(`select setval(pg_get_serial_sequence('"${t}"', '${c.column}'), greatest(max("${c.column}"), 1), max("${c.column}") is not null) from "${t}"`);
        }
      }
      if (photosFrom && photosTo) {
        for (const t of ["rooms", "listings"]) {
          await dst.unsafe(`update "${t}" set photos = array(select replace(p, $1, $2) from unnest(photos) with ordinality u(p, i) order by i) where photos::text like '%' || $1 || '%'`, [photosFrom, photosTo]);
        }
      }
    });
  });
  return report;
}
