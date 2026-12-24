/**
 * Plan 01 S4: the standing isolation group. Every release must pass it (docs/testing.md).
 * Partner A is Dada's Beach House and Partner B is Hotel Vedansh (both exist from migration 0007).
 * Each gets a row in every Partner-owned table; then A tries to read, change and delete B's.
 */
import { describe, expect, it } from "vitest";
import { setupTestDb } from "./harness";
import { partnerSql, withPartner } from "@/lib/server/db";
import { getBookingById, getBookingByToken, listBookingsForUser } from "@/lib/server/bookings";
import { applyStaffAction, getAdminBooking, recordManualPayment, saveBookingNotes } from "@/lib/server/admin-bookings";
import { listAllMenuItems, listAllRooms } from "@/lib/server/catalog-repo";
import { listBookingsInRange } from "@/lib/server/admin-repo";
import { listAudit } from "@/lib/server/audit-repo";
import { listNotifications } from "@/lib/server/notify";
import { getSettings } from "@/lib/server/settings-repo";

const t = setupTestDb();
const A = "00000000-0000-4000-8000-000000000002";
const B = "00000000-0000-4000-8000-000000000003";

/** Every table with a partner_id column. The meta-test (TC-TEN-15) fails if one is missing here. */
const COVERED = [
  "rooms", "bookings", "booking_rooms", "booking_meals", "menu_items", "ala_carte_orders",
  "ala_carte_order_items", "payments", "notifications", "admin_audit_log", "settings", "usage_events", "usage_daily", "listings",
  "partner_memberships", "partner_applications", "whatsapp_conversations", "whatsapp_messages", "whatsapp_sends",
] as const;

interface Seeded { roomId: string; bookingId: string; reference: string; token: string }

async function seedPartner(p: string, tag: string): Promise<Seeded> {
  const sql = t.sql;
  const [room] = await sql<{ id: string }[]>`
    insert into rooms (partner_id, name, slug, max_occupancy, base_price) values (${p}, ${"Room " + tag}, ${"room-" + tag}, 2, 5000) returning id`;
  const [bk] = await sql<{ id: string }[]>`
    insert into bookings (partner_id, reference, access_token, guest_name, guest_phone, guest_email, num_guests, check_in, check_out, status)
    values (${p}, ${"GT-" + tag}, ${"tok-" + tag}, ${"Guest " + tag}, '+919876543210', ${tag + "@example.com"}, 2, '2027-02-01', '2027-02-03', 'confirmed')
    returning id`;
  await sql`insert into booking_rooms (booking_id, room_id, guests, price_per_night, gst_rate) values (${bk.id}, ${room.id}, 2, 5000, 5)`;
  await sql`insert into booking_meals (partner_id, booking_id, date, meal_type, quantity) values (${p}, ${bk.id}, '2027-02-01', 'dinner', 2)`;
  const [mi] = await sql<{ id: string }[]>`insert into menu_items (partner_id, name, price) values (${p}, ${"Dish " + tag}, 100) returning id`;
  const [ord] = await sql<{ id: string }[]>`insert into ala_carte_orders (partner_id, booking_id) values (${p}, ${bk.id}) returning id`;
  await sql`insert into ala_carte_order_items (partner_id, order_id, menu_item_id, quantity, price_at_order) values (${p}, ${ord.id}, ${mi.id}, 1, 100)`;
  await sql`insert into payments (partner_id, booking_id, kind, provider, amount, status) values (${p}, ${bk.id}, 'deposit', 'manual', 100, 'paid')`;
  await sql`insert into notifications (partner_id, event, audience, channel, recipient, body, booking_id) values (${p}, 'booking.confirmed', 'guest', 'sms', '+919876543210', ${"hi " + tag}, ${bk.id})`;
  await sql`insert into admin_audit_log (partner_id, actor_email, action, entity, entity_id) values (${p}, 'staff@example.com', 'booking.check_in', 'booking', ${"GT-" + tag})`;
  await sql`insert into settings (partner_id, key, value) values (${p}, 'deposit', ${sql.json({ type: "percent", value: tag === "a" ? 10 : 50 })})`;
  await sql`insert into usage_events (partner_id, meter, channel, src, dedupe_key) values (${p}, 'enquiry_click', 'whatsapp', 'card', ${"dk-" + tag})`;
  await sql`insert into usage_daily (partner_id, day, meter, channel, src, n) values (${p}, '2027-02-01', 'listing_view', 'page', 'detail', 3)`;
  const [member] = await sql<{ id: string }[]>`insert into users (email) values (${"member-" + tag + "@example.com"}) returning id`;
  await sql`insert into partner_memberships (partner_id, user_id, role) values (${p}, ${member.id}, 'owner')`;
  await sql`insert into partner_applications (partner_id, user_id, status) values (${p}, ${member.id}, 'approved')`;
  const [chat] = await sql<{ id: string }[]>`
    insert into whatsapp_conversations (partner_id, phone_number_id, user_id, last_message_at) values (${p}, '1', ${"IN." + tag}, now()) returning id`;
  await sql`insert into whatsapp_messages (partner_id, conversation_id, provider_message_id, kind, body, sent_at) values (${p}, ${chat.id}, ${"wamid." + tag}, 'text', 'hi', now())`;
  await sql`insert into whatsapp_sends (partner_id, phone_number_id, kind) values (${p}, '1', 'reply')`;
  return { roomId: room.id, bookingId: bk.id, reference: "GT-" + tag, token: "tok-" + tag };
}

/** A write against B's rows must change nothing: either it matches no visible row, or the role may not write the table at all. */
async function changesNothing(run: () => Promise<{ count: number }>) {
  try {
    expect((await run()).count).toBe(0);
  } catch (err) {
    if ((err as { code?: string }).code !== "42501") throw err;
  }
}

async function counts(partner: string) {
  const out: Record<string, number> = {};
  for (const tbl of COVERED) {
    const [r] = await t.sql.unsafe(`select count(*)::int as n from ${tbl} where partner_id = '${partner}'`);
    out[tbl] = r.n;
  }
  return out;
}

describe("isolation: Partner A cannot touch Partner B (raw SQL, every Partner-owned table)", () => {
  for (const tbl of COVERED) {
    it(`[smoke] TC-TEN-01 ${tbl}: A reads, updates and deletes none of B's rows`, async () => {
      await seedPartner(A, "a");
      await seedPartner(B, "b");
      const bBefore = await counts(B);
      expect(bBefore[tbl]).toBeGreaterThan(0);

      await withPartner(A, async () => {
        const sql = partnerSql();
        const own = await sql.unsafe(`select count(*)::int as n from ${tbl}`);
        const ownA = await sql.unsafe(`select count(*)::int as n from ${tbl} where partner_id = '${A}'`);
        expect(own[0].n).toBe(ownA[0].n); // everything A can see is A's own
        const seenB = await sql.unsafe(`select count(*)::int as n from ${tbl} where partner_id = '${B}'`);
        expect(seenB[0].n).toBe(0);
      });
      // A refused statement fails the whole transaction, so each write gets a scope of its own.
      await changesNothing(() => withPartner(A, async () => partnerSql().unsafe(`update ${tbl} set partner_id = partner_id where partner_id = '${B}'`)));
      await changesNothing(() => withPartner(A, async () => partnerSql().unsafe(`delete from ${tbl} where partner_id = '${B}'`)));

      expect(await counts(B)).toEqual(bBefore); // nothing of B's changed
    });
  }
});

describe("isolation: through the real repos", () => {
  it("[smoke] TC-TEN-01 A's staff cannot see or change B's bookings by list, by id, or by action", async () => {
    await seedPartner(A, "a");
    const b = await seedPartner(B, "b");
    await withPartner(A, async () => {
      expect((await listBookingsInRange("2027-01-01", "2027-12-31")).map((r) => r.reference)).toEqual(["GT-a"]);
      expect(await getAdminBooking(b.bookingId)).toBeNull();
      expect(await getBookingById(b.bookingId)).toBeNull();
      await expect(applyStaffAction(b.bookingId, "cancel", "staff@example.com")).rejects.toMatchObject({ code: "NOT_FOUND" });
      await expect(saveBookingNotes(b.bookingId, "note", "staff@example.com")).rejects.toMatchObject({ code: "NOT_FOUND" });
      await expect(recordManualPayment(b.bookingId, { amount: 100, method: "cash" }, "staff@example.com")).rejects.toMatchObject({ code: "NOT_FOUND" });
    });
    const [after] = await t.sql`select status, notes from bookings where id = ${b.bookingId}`;
    expect(after.status).toBe("confirmed");
    expect(after.notes).toBeNull();
    expect(await t.sql`select 1 from payments where booking_id = ${b.bookingId}`).toHaveLength(1);
  });

  it("[sanity] TC-TEN-01 A's lists of rooms, menu, notifications, audit and settings hold only A's", async () => {
    await seedPartner(A, "a");
    await seedPartner(B, "b");
    await withPartner(A, async () => {
      expect((await listAllRooms("2027-02-01")).map((r) => r.name)).toEqual(["Room a"]);
      expect((await listAllMenuItems()).map((m) => m.name)).toEqual(["Dish a"]);
      expect((await listNotifications()).map((n) => n.recipient)).toEqual(["+919876543210"]);
      expect((await listNotifications()).every((n) => n.bookingId !== null && n.reference === "GT-a")).toBe(true);
      expect((await listAudit()).map((e) => e.entityId)).toEqual(["GT-a"]);
      expect((await getSettings()).deposit.value).toBe(10);
    });
    await withPartner(B, async () => {
      expect((await listAudit()).map((e) => e.entityId)).toEqual(["GT-b"]);
      expect((await getSettings()).deposit.value).toBe(50);
    });
  });

  it("[sanity] TC-TEN-02 a booking token from Partner A resolves under A and returns nothing under B", async () => {
    const a = await seedPartner(A, "a");
    await seedPartner(B, "b");
    expect(await withPartner(A, () => getBookingByToken(a.token))).not.toBeNull();
    expect(await withPartner(B, () => getBookingByToken(a.token))).toBeNull();
    // the same holds for a signed-in guest whose email matches a booking of the other Partner
    expect(await withPartner(B, () => listBookingsForUser("00000000-0000-4000-8000-0000000000ff", "a@example.com"))).toEqual([]);
  });
});

describe("isolation: the meta-test", () => {
  it("[smoke] TC-TEN-15 every table with partner_id has a row-level-security policy and appears in this suite", async () => {
    const owned = await t.sql<{ table_name: string }[]>`
      select table_name from information_schema.columns
       where table_schema = ${t.schema} and column_name = 'partner_id' order by table_name`;
    const tables = owned.map((r) => r.table_name);

    const policies = await t.sql<{ tablename: string; qual: string; with_check: string }[]>`
      select tablename, qual, with_check from pg_policies where schemaname = ${t.schema} and policyname = 'partner_isolation'`;
    const withPolicy = new Map(policies.map((p) => [p.tablename, p]));
    const rls = await t.sql<{ relname: string; on: boolean }[]>`
      select c.relname, c.relrowsecurity as on from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = ${t.schema} and c.relkind = 'r'`;
    const rlsOn = new Map(rls.map((r) => [r.relname, r.on]));

    for (const tbl of tables) {
      expect(withPolicy.has(tbl), `${tbl} has no partner_isolation policy`).toBe(true);
      expect(withPolicy.get(tbl)!.qual, `${tbl} policy does not use app.partner_id`).toContain("app.partner_id");
      expect(withPolicy.get(tbl)!.with_check, `${tbl} policy has no with check`).toContain("app.partner_id");
      expect(rlsOn.get(tbl), `${tbl} has row level security off`).toBe(true);
    }
    // A new Partner-owned table must be added to COVERED above (and seeded in seedPartner), or this fails.
    expect([...COVERED].sort()).toEqual(tables);
  });
});
