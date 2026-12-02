import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";

/** Own schemas (not the shared harness) so we can stop the migrations part-way. */
type Sql = ReturnType<typeof postgres>;
const P1 = "00000000-0000-4000-8000-000000000001";
const DIR = path.resolve("db/migrations");
const files = fs.readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort();

let admin: Sql;
const schemas: string[] = [];

async function freshSchema(): Promise<Sql> {
  const schema = `test_${crypto.randomBytes(5).toString("hex")}`;
  schemas.push(schema);
  await admin.unsafe(`create schema ${schema}`);
  return postgres(inject("testDatabaseUrl"), {
    max: 1, prepare: false, onnotice: () => {}, connection: { search_path: `${schema},public` },
  });
}
const apply = async (sql: Sql, list: string[]) => {
  for (const f of list) await sql.unsafe(fs.readFileSync(path.join(DIR, f), "utf8"));
};

beforeAll(() => { admin = postgres(inject("testDatabaseUrl"), { max: 1, onnotice: () => {} }); });
afterAll(async () => {
  for (const s of schemas) await admin.unsafe(`drop schema if exists ${s} cascade`);
  await admin.end();
});

describe("migration 0009 on a database that already has data", () => {
  it("[sanity] TC-TEN-07 rows created before the migration end up on Partner #1, with their links intact", async () => {
    const sql = await freshSchema();
    const before = files.filter((f) => f < "0009");
    const after = files.filter((f) => f >= "0009");
    await apply(sql, before);

    const [room] = await sql<{ id: string }[]>`
      insert into rooms (name, slug, max_occupancy, base_price) values ('Old Room', 'old-room', 2, 5000) returning id`;
    const [bk] = await sql<{ id: string }[]>`
      insert into bookings (reference, access_token, guest_name, guest_phone, guest_email, num_guests, check_in, check_out)
      values ('GT-OLD', 'tok-old', 'G', '+919876543210', 'g@example.com', 2, '2026-12-01', '2026-12-03') returning id`;
    await sql`insert into booking_rooms (booking_id, room_id, guests, price_per_night, gst_rate) values (${bk.id}, ${room.id}, 2, 5000, 5)`;
    await sql`insert into booking_meals (booking_id, date, meal_type, quantity) values (${bk.id}, '2026-12-01', 'dinner', 2)`;
    const [mi] = await sql<{ id: string }[]>`insert into menu_items (name, price) values ('Old Dish', 100) returning id`;
    const [ord] = await sql<{ id: string }[]>`insert into ala_carte_orders (booking_id) values (${bk.id}) returning id`;
    await sql`insert into ala_carte_order_items (order_id, menu_item_id, quantity, price_at_order) values (${ord.id}, ${mi.id}, 1, 100)`;
    await sql`insert into payments (booking_id, kind, provider, amount) values (${bk.id}, 'deposit', 'manual', 100)`;
    await sql`insert into notifications (event, audience, channel, recipient, body) values ('booking.confirmed', 'guest', 'sms', '+919876543210', 'hi')`;
    await sql`insert into admin_audit_log (actor_email, action, entity) values ('a@example.com', 'settings.save', 'settings')`;
    await sql`insert into settings (key, value) values ('deposit', '{"type":"percent","value":30}')`;

    await apply(sql, after);

    for (const table of [
      "rooms", "bookings", "booking_rooms", "booking_meals", "menu_items", "ala_carte_orders",
      "ala_carte_order_items", "payments", "notifications", "admin_audit_log", "settings",
    ]) {
      const rows = await sql.unsafe(`select partner_id, count(*) over () as n from ${table}`);
      expect(rows.length, table).toBe(1);
      expect(rows[0].partner_id, table).toBe(P1);
    }
    // links survive: the old booking still holds its room under the Partner-scoped rule
    const [held] = await sql`select count(*)::int as n from booking_rooms br join bookings b on b.id = br.booking_id where b.reference = 'GT-OLD'`;
    expect(held.n).toBe(1);
    // and the old settings row is still addressable by its key
    const [dep] = await sql`select value from settings where partner_id = ${P1} and key = 'deposit'`;
    expect(dep.value).toEqual({ type: "percent", value: 30 });
    // the audit log lost its old text column
    const cols = await sql`select 1 from information_schema.columns where table_name = 'admin_audit_log' and column_name = 'tenant_id' and table_schema = current_schema()`;
    expect(cols).toHaveLength(0);
    await sql.end();
  });
});

describe("sample-data seed", () => {
  it("[sanity] TC-TEN-16 db/seed.sql can run twice: no error, no duplicates, everything on Partner #1", async () => {
    const sql = await freshSchema();
    await apply(sql, files);
    const seed = fs.readFileSync(path.resolve("db/seed.sql"), "utf8");
    const count = async () => {
      const [r] = await sql`select
        (select count(*) from rooms)::int as rooms, (select count(*) from menu_items)::int as menu,
        (select count(*) from settings)::int as settings,
        (select count(*) from rooms where partner_id <> ${P1})::int as stray`;
      return r;
    };
    await sql.unsafe(seed);
    const first = await count();
    expect(first.rooms).toBeGreaterThan(0);
    await sql.unsafe(seed);
    expect(await count()).toEqual(first);
    expect(first.stray).toBe(0);
    await sql.end();
  });
});
