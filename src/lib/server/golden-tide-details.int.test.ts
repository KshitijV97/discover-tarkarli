import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { setupTestDb } from "@/test/integration/harness";
import { PARTNER_1 } from "@/test/integration/factories";
import { getSettings } from "./settings-repo";
import { groupByType } from "@/lib/booking/room-types";
import { listActiveRooms } from "./rooms-repo";
import { listPublishedListings } from "./platform-listings-repo";

const t = setupTestDb();
const read = (f: string) => fs.readFileSync(path.resolve("db", f), "utf8");
const migrate = () => t.sql.unsafe(read("migrations/0014_golden_tide_real_details.sql"));
const rooms = () => t.sql<{ name: string; slug: string; price: number; sleeps: number; amenities: string[] }[]>`
  select name, slug, base_price::int as price, max_occupancy as sleeps, amenities from rooms order by sort_order`;

describe("migration 0014 on a database holding the sample data", () => {
  beforeEach(async () => { await t.sql.unsafe(read("seed.sql")); });

  it("TC-CAT-20 sample rooms become the owner's rooms and prices, and running it again changes nothing", async () => {
    await migrate();
    const first = await rooms();
    expect(first.map((r) => [r.name, r.slug, r.price])).toEqual([
      ["Room 1", "room-1", 3500], ["Room 2", "room-2", 3500], ["Room 3", "room-3", 4500],
      ["Room 4", "room-4", 4500], ["Room 5", "room-5", 3500], ["Room 6", "room-6", 3500],
    ]);
    expect(first.every((r) => r.sleeps === 2 && r.amenities.join() === "AC")).toBe(true);
    await migrate();
    expect(await rooms()).toEqual(first);
  });

  it("TC-CAT-25 migration 0017 groups the rooms by price into two types, and keeps a type already set", async () => {
    await migrate();
    await t.sql`update rooms set room_type = 'Family room' where slug = 'room-6'`;
    await t.sql.unsafe(read("migrations/0017_golden_tide_room_types.sql"));
    const types = groupByType(await listActiveRooms());
    expect(types.map((x) => [x.name, x.basePrice, x.roomIds.length])).toEqual([
      ["Standard room", 350000, 3], ["Premium room", 450000, 2], ["Family room", 350000, 1],
    ]);
  });

  it("TC-CAT-26 migration 0019 sets the owner's capacities, keeps one edited in admin, and leaves two room types", async () => {
    await migrate();
    await t.sql.unsafe(read("migrations/0017_golden_tide_room_types.sql"));
    await t.sql.unsafe(read("migrations/0019_golden_tide_room_capacity.sql"));
    expect((await rooms()).map((r) => r.sleeps)).toEqual([3, 3, 4, 4, 3, 3]);
    expect(groupByType(await listActiveRooms()).map((x) => [x.name, x.maxOccupancy, x.roomIds.length])).toEqual([
      ["Standard room", 3, 4], ["Premium room", 4, 2],
    ]);
    await t.sql`update rooms set max_occupancy = 5 where slug = 'room-6'`;
    await t.sql.unsafe(read("migrations/0019_golden_tide_room_capacity.sql"));
    expect((await rooms()).map((r) => r.sleeps)).toEqual([3, 3, 4, 4, 3, 5]);
  });

  it("TC-CAT-24 seeding again after the migration does not bring the sample rooms back", async () => {
    await migrate();
    await t.sql.unsafe(read("seed.sql"));
    expect((await rooms()).map((r) => r.name)).toEqual(["Room 1", "Room 2", "Room 3", "Room 4", "Room 5", "Room 6"]);
  });

  it("TC-CAT-21 a room or contact detail already edited in admin is kept", async () => {
    await t.sql`update rooms set base_price = 9999 where slug = 'coral-room'`;
    await t.sql`update settings set value = value || '{"phone":"+91 90000 00000"}'::jsonb where key = 'property'`;
    await migrate();
    expect((await rooms())[2]).toMatchObject({ name: "Coral Room", price: 9999 });
    const { property } = await getSettings();
    expect(property.phone).toBe("+91 90000 00000");
    expect(property.email).toBe("goldentideretreat@gmail.com");
  });

  it("TC-CAT-22 contact details are filled in, also when the row was stored as a JSON string", async () => {
    await t.sql`update settings set value = to_jsonb(value::text) where partner_id = ${PARTNER_1} and key = 'property'`;
    await migrate();
    expect((await getSettings()).property).toMatchObject({
      name: "Golden Tide Retreat", phone: "+91 70288 46840", email: "goldentideretreat@gmail.com",
      address: "Tarkarli Bhutnath Wairy Beach Road, Wayari, Maharashtra 416606, India",
    });
  });

  it("TC-CAT-23 contact details are added when no property settings were ever saved", async () => {
    await t.sql`delete from settings where key = 'property'`;
    await migrate();
    expect((await getSettings()).property).toMatchObject({ name: "Golden Tide Retreat", phone: "+91 70288 46840" });
  });
});

it("TC-LST-18 Golden Tide's listing has its own WhatsApp and call number", async () => {
  const stay = (await listPublishedListings("stay")).find((s) => s.partnerSlug === "golden-tide-retreat")!;
  expect([stay.phoneWhatsapp, stay.phoneCall]).toEqual(["+917028846840", "+917028846840"]);
});
