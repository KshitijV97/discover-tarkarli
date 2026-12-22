import fs from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { copyDatabase } from "../../../scripts/lib/copy-database.mjs";
import { setupTestDb } from "./harness";

/** scripts/move-region.mjs: moving the live data to a new database without losing or changing a row. */
const t = setupTestDb();
const TARGET = "copy_target";
let target: ReturnType<typeof postgres>;
const GT = "00000000-0000-4000-8000-000000000001";

beforeAll(async () => {
  target = postgres(inject("testDatabaseUrl"), { max: 1, prepare: false, onnotice: () => {}, connection: { search_path: `${TARGET},public` } });
  await target.unsafe(`drop schema if exists ${TARGET} cascade; create schema ${TARGET}`);
  const dir = path.resolve("db/migrations");
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) await target.unsafe(fs.readFileSync(path.join(dir, f), "utf8"));
});
afterAll(async () => { await target?.unsafe(`drop schema if exists ${TARGET} cascade`); await target?.end(); });

async function seedSource() {
  const [room] = await t.sql`insert into rooms (partner_id, name, slug, description, base_price, max_occupancy, photos)
    values (${GT}, 'Sea "quoted"\tRoom', 'sea', ${"line one\nline two \\ ₹"}, 4500.50, 2, ${["https://old.test/a.webp", "https://else.test/b.webp"]}) returning id`;
  const [b] = await t.sql`insert into bookings (partner_id, reference, access_token, guest_name, guest_phone, guest_email, num_guests, check_in, check_out, status)
    values (${GT}, 'GT-copy', 'token-copy', 'Asha', '+919876543210', 'asha@example.com', 2, '2027-02-01', '2027-02-03', 'confirmed') returning id`;
  await t.sql`insert into booking_rooms (booking_id, room_id, guests, price_per_night, gst_rate) values (${b.id}, ${room.id}, 2, 4500.50, 5)`;
  await t.sql`insert into settings (partner_id, key, value) values (${GT}, 'booking', ${t.sql.json({ a: 1, note: "null" })})`;
  await t.sql`insert into usage_events (partner_id, meter, channel, src, dedupe_key) values (${GT}, 'enquiry_click', 'whatsapp', 'card', 'k1'), (${GT}, 'enquiry_click', 'call', 'card', 'k2')`;
}

describe("copyDatabase", () => {
  it("[sanity] TC-OPS-10 copies every row unchanged, moves photo links, and new rows keep working", async () => {
    await seedSource();
    const report = await copyDatabase(t.sql, target, { photosFrom: "https://old.test", photosTo: "https://new.test" });
    expect(report.find((r) => r.table === "bookings")).toMatchObject({ rows: 1 });
    expect((await target`select name, description, base_price, photos from rooms`)[0]).toEqual({
      name: 'Sea "quoted"\tRoom', description: "line one\nline two \\ ₹", base_price: "4500.50", photos: ["https://new.test/a.webp", "https://else.test/b.webp"],
    });
    const stay = (s: typeof target) => s`select stay::text, blocks_inventory from booking_rooms`;
    expect(await stay(target)).toEqual(await stay(t.sql));
    // Identity numbering carries on, triggers are back on, and double-booking is still impossible.
    await target`insert into usage_events (partner_id, meter, channel, src, dedupe_key) values (${GT}, 'enquiry_click', 'whatsapp', 'card', 'k3')`;
    const [other] = await target`insert into bookings (partner_id, reference, access_token, guest_name, guest_phone, guest_email, num_guests, check_in, check_out, status)
      values (${GT}, 'GT-x', 'token-x', 'B', '+919876543211', 'b@example.com', 2, '2027-02-02', '2027-02-04', 'confirmed') returning id`;
    const clash = target`insert into booking_rooms (booking_id, room_id, guests, price_per_night, gst_rate) select ${other.id}, room_id, 2, 1, 5 from booking_rooms`;
    await expect(clash).rejects.toMatchObject({ code: "23P01" });
  });

  it("[sanity] TC-OPS-11 never overwrites a database that holds bookings unless told to", async () => {
    await seedSource();
    await target`update bookings set guest_name = 'Someone new'`;
    await expect(copyDatabase(t.sql, target, {})).rejects.toThrow(/already holds/);
    expect((await target`select guest_name from bookings`)[0].guest_name).toBe("Someone new");
    await copyDatabase(t.sql, target, { replace: true });
    expect((await target`select guest_name from bookings`)[0].guest_name).toBe("Asha");
  });

  it("TC-OPS-12 stops before touching anything when the two databases have different tables", async () => {
    await seedSource();
    await target.unsafe("alter table rooms add column extra text");
    try {
      await expect(copyDatabase(t.sql, target, { replace: true })).rejects.toThrow(/rooms/);
      expect(await target`select 1 from bookings`).toHaveLength(1);
    } finally { await target.unsafe("alter table rooms drop column extra"); }
  });
});
