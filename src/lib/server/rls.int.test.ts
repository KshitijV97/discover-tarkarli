import { describe, expect, it } from "vitest";
import { setupTestDb } from "@/test/integration/harness";
import { afterCommit, partnerSql, withPartner } from "./db";
import { getSettings } from "./settings-repo";

const t = setupTestDb();
const A = "00000000-0000-4000-8000-000000000002";
const B = "00000000-0000-4000-8000-000000000003";

async function seedBooking(partner: string, ref: string) {
  await t.sql`
    insert into bookings (partner_id, reference, access_token, guest_name, guest_phone, guest_email, num_guests, check_in, check_out)
    values (${partner}, ${ref}, ${ref + "-tok"}, 'G', '+919876543210', 'g@example.com', 2, '2027-02-01', '2027-02-03')`;
}

describe("row-level security (plan 01 S3)", () => {
  it("[smoke] TC-TEN-11 inside withPartner(A), a query with no where returns only A's rows", async () => {
    await seedBooking(A, "GT-A1"); await seedBooking(A, "GT-A2"); await seedBooking(B, "GT-B1");
    const rows = await withPartner(A, async () => partnerSql()`select reference from bookings order by reference`);
    expect(rows.map((r) => r.reference)).toEqual(["GT-A1", "GT-A2"]);
    const rowsB = await withPartner(B, async () => partnerSql()`select reference from bookings`);
    expect(rowsB.map((r) => r.reference)).toEqual(["GT-B1"]);
  });

  it("[smoke] TC-TEN-12 inside withPartner(A), writing a row for B is refused", async () => {
    await seedBooking(B, "GT-B1");
    await expect(withPartner(A, async () => partnerSql()`
      insert into rooms (partner_id, name, slug, max_occupancy, base_price) values (${B}, 'Sneaky', 'sneaky', 2, 1)`))
      .rejects.toMatchObject({ code: "42501" });
    // updating B's row does nothing (it is invisible), and moving A's row to B is refused
    const upd = await withPartner(A, async () => partnerSql()`update bookings set guest_name = 'Hacked' where reference = 'GT-B1'`);
    expect(upd.count).toBe(0);
    await seedBooking(A, "GT-A1");
    await expect(withPartner(A, async () => partnerSql()`update bookings set partner_id = ${B} where reference = 'GT-A1'`))
      .rejects.toMatchObject({ code: "42501" });
    const [b] = await t.sql`select guest_name from bookings where reference = 'GT-B1'`;
    expect(b.guest_name).toBe("G");
  });

  it("[sanity] TC-TEN-13 with no Partner set, partner tables return zero rows (fail closed)", async () => {
    await seedBooking(A, "GT-A1");
    const rows = await t.sql.begin(async (tx) => {
      await tx.unsafe("set local role app_partner");
      return tx`select * from bookings`;
    });
    expect(rows).toHaveLength(0);
    // and a connection that was reused after a Partner transaction does not remember the Partner
    await withPartner(A, async () => partnerSql()`select 1`);
    const again = await t.sql.begin(async (tx) => { await tx.unsafe("set local role app_partner"); return tx`select * from bookings`; });
    expect(again).toHaveLength(0);
  });

  it("[sanity] TC-TEN-14 the same settings key holds different values per Partner, and each sees its own", async () => {
    await t.sql`insert into settings (partner_id, key, value) values
      (${A}, 'deposit', '{"type":"percent","value":10}'), (${B}, 'deposit', '{"type":"percent","value":50}')`;
    expect((await withPartner(A, () => getSettings())).deposit.value).toBe(10);
    expect((await withPartner(B, () => getSettings())).deposit.value).toBe(50);
  });

  it("[sanity] TC-TEN-19 afterCommit work runs after the commit, and is dropped when the transaction rolls back", async () => {
    const order: string[] = [];
    await withPartner(A, async () => {
      await afterCommit(async () => { order.push("after"); });
      order.push("body");
    });
    expect(order).toEqual(["body", "after"]);

    let ran = false;
    await expect(withPartner(A, async () => {
      await afterCommit(async () => { ran = true; });
      throw new Error("rolled back");
    })).rejects.toThrow("rolled back");
    expect(ran).toBe(false);
  });
});
