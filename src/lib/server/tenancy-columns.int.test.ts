import { describe, expect, it } from "vitest";
import { setupTestDb } from "@/test/integration/harness";

const t = setupTestDb();
const P1 = "00000000-0000-4000-8000-000000000001";
const P2 = "00000000-0000-4000-8000-000000000002";
const OWNED = [
  "rooms", "bookings", "booking_rooms", "booking_meals", "menu_items", "ala_carte_orders",
  "ala_carte_order_items", "payments", "notifications", "admin_audit_log", "settings", "usage_events", "usage_daily",
];

async function room(partner: string, name: string) {
  const [r] = await t.sql<{ id: string }[]>`
    insert into rooms (partner_id, name, slug, max_occupancy, base_price)
    values (${partner}, ${name}, ${name.toLowerCase()}, 2, 5000) returning id`;
  return r.id;
}
async function booking(partner: string, ref: string, ci: string, co: string) {
  const [b] = await t.sql<{ id: string }[]>`
    insert into bookings (partner_id, reference, access_token, guest_name, guest_phone, guest_email, num_guests, check_in, check_out)
    values (${partner}, ${ref}, ${ref + "-tok"}, 'G', '+919876543210', 'g@example.com', 2, ${ci}, ${co}) returning id`;
  return b.id;
}
async function book(partner: string, roomId: string, ref: string, ci: string, co: string) {
  const id = await booking(partner, ref, ci, co);
  await t.sql`insert into booking_rooms (booking_id, room_id, guests, price_per_night, gst_rate)
              values (${id}, ${roomId}, 2, 5000, 5)`;
}

describe("partner_id columns (plan 01 S1)", () => {
  it("[sanity] TC-TEN-07 every partner-owned table has a non-null partner_id, with no default", async () => {
    const cols = await t.sql<{ table_name: string; is_nullable: string }[]>`
      select table_name, is_nullable from information_schema.columns
       where table_schema = ${t.schema} and column_name = 'partner_id'`;
    const byTable = new Map(cols.map((c) => [c.table_name, c.is_nullable]));
    for (const table of OWNED) expect(byTable.get(table), table).toBe("NO");

    // S2 dropped the Partner #1 default: forgetting the Partner is an error, not a silent Partner #1 row.
    await expect(
      t.sql`insert into rooms (name, slug, max_occupancy, base_price) values ('No Partner', 'no-partner', 2, 5000)`,
    ).rejects.toMatchObject({ code: "23502" });
    await expect(t.sql`insert into settings (key, value) values ('deposit', '{}')`).rejects.toMatchObject({ code: "23502" });
  });

  it("[sanity] TC-TEN-03 the same room name and dates can be booked under two Partners", async () => {
    const a = await room(P1, "Sea View");
    const b = await room(P2, "Sea View");
    await book(P1, a, "GT-A", "2027-02-01", "2027-02-03");
    await expect(book(P2, b, "GT-B", "2027-02-01", "2027-02-03")).resolves.toBeUndefined();
    const rows = await t.sql`select partner_id from booking_rooms order by partner_id`;
    expect(rows.map((r) => r.partner_id)).toEqual([P1, P2]);
  });

  it("[smoke] TC-TEN-08 double-booking within one Partner is still refused (23P01)", async () => {
    const a = await room(P1, "Sea View");
    await book(P1, a, "GT-A", "2027-02-01", "2027-02-03");
    await expect(book(P1, a, "GT-B", "2027-02-02", "2027-02-04")).rejects.toMatchObject({ code: "23P01" });
    await expect(book(P1, a, "GT-C", "2027-02-03", "2027-02-05")).resolves.toBeUndefined(); // same-day turnover
  });

  it("[sanity] settings keys are unique per Partner, not globally", async () => {
    await t.sql`insert into settings (partner_id, key, value) values (${P1}, 'deposit', '{"v":1}'), (${P2}, 'deposit', '{"v":2}')`;
    await expect(t.sql`insert into settings (partner_id, key, value) values (${P1}, 'deposit', '{}')`).rejects.toBeDefined();
  });
});
