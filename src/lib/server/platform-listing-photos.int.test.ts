import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { StorageProvider } from "@/lib/storage";
import { setupTestDb } from "@/test/integration/harness";
import { getEditableListing, saveListing } from "./platform-listing-editor";
import { addListingPhoto, getListingPhotos, moveListingPhoto, removeListingPhoto } from "./platform-listing-photos";
import { getPublishedListingBySlug } from "./platform-listings-repo";

const t = setupTestDb();
const DADA = "dada-vengurlekars-beach-house";
const OWNER = "dada@dt.test";

class FakeStorage implements StorageProvider {
  files = new Map<string, Buffer>();
  failAfter = Infinity;
  failRemove = false;
  async put(path: string, data: Buffer) { if (this.files.size >= this.failAfter) throw new Error("storage is down"); this.files.set(path, data); }
  async remove(paths: string[]) { if (this.failRemove) throw new Error("storage is down"); paths.forEach((p) => this.files.delete(p)); }
  publicUrl(path: string) { return `https://photos.test/${path}`; }
}
let store: FakeStorage;
let photo: Buffer;
let before: { id: string; photos: string[] }[];
beforeEach(async () => {
  store = new FakeStorage();
  photo ??= await sharp({ create: { width: 900, height: 600, channels: 3, background: "#3388aa" } }).jpeg().toBuffer();
  before = await t.sql`select id, photos from listings`; // listings come from a migration, so the harness does not reset them
});
afterEach(async () => {
  for (const l of before) await t.sql`update listings set photos = ${l.photos} where id = ${l.id}`;
  await t.sql`truncate admin_audit_log`;
});
const open = async () => (await getListingPhotos(DADA))!;
const add = async (partnerId: string) => (await addListingPhoto(store, partnerId, photo, OWNER)).at(-1)!;

describe("listing photos", () => {
  it("TC-MEDIA-04 an uploaded photo is stored at every width, public at once, and audited", async () => {
    const { partnerId } = await open();
    const url = await add(partnerId);
    expect(url).toMatch(new RegExp(`^https://photos\\.test/partners/${partnerId}/[0-9a-f-]{36}\\.webp$`));
    expect(store.files.size).toBe(5);
    expect((await getPublishedListingBySlug(DADA))!.photos.at(-1)).toBe(url);
    const [a] = await t.sql`select partner_id, actor_email, detail from admin_audit_log where action = 'listing.photo.add'`;
    expect(a).toMatchObject({ partner_id: partnerId, actor_email: OWNER, detail: { url } });
  });

  it("TC-MEDIA-05 one Partner's changes never touch another's photos or files", async () => {
    const mine = await open();
    const other = (await getListingPhotos("hotel-vedansh"))!;
    const url = await add(mine.partnerId);
    await expect(removeListingPhoto(store, other.partnerId, url, OWNER)).rejects.toThrow(/no longer/);
    await expect(moveListingPhoto(other.partnerId, url, "cover", OWNER)).rejects.toThrow(/no longer/);
    expect(store.files.size).toBe(5);
    expect((await open()).photos).toContain(url);
    expect((await getListingPhotos("hotel-vedansh"))!.photos).toEqual(other.photos);
  });

  it("TC-MEDIA-06 removing a photo takes it off the page and deletes every width", async () => {
    const { partnerId, photos } = await open();
    const url = await add(partnerId);
    expect(await removeListingPhoto(store, partnerId, url, OWNER)).toEqual({ photos, filesDeleted: true });
    expect(store.files.size).toBe(0);
  });

  it("TC-MEDIA-06 a photo we did not store is only taken off the page; a failed file delete is reported", async () => {
    const { partnerId } = await open();
    const outside = "https://elsewhere.test/a.webp";
    await t.sql`update listings set photos = ${[outside]} where partner_id = ${partnerId}`;
    const url = await add(partnerId);
    store.failRemove = true;
    expect(await removeListingPhoto(store, partnerId, outside, OWNER)).toEqual({ photos: [url], filesDeleted: true });
    expect(await removeListingPhoto(store, partnerId, url, OWNER)).toEqual({ photos: [], filesDeleted: false });
  });

  it("TC-MEDIA-07 photos can be moved, and the first is the cover", async () => {
    const { partnerId } = await open();
    await t.sql`update listings set photos = '{a,b,c}' where partner_id = ${partnerId}`;
    expect(await moveListingPhoto(partnerId, "c", "cover", OWNER)).toEqual(["c", "a", "b"]);
    expect(await moveListingPhoto(partnerId, "b", "earlier", OWNER)).toEqual(["c", "b", "a"]);
    expect(await moveListingPhoto(partnerId, "c", "later", OWNER)).toEqual(["b", "c", "a"]);
    expect(await moveListingPhoto(partnerId, "a", "later", OWNER)).toEqual(["b", "c", "a"]); // already last
  });

  it("TC-MEDIA-08 stops at 12, even when uploads arrive together, and leaves no stray files", async () => {
    const { partnerId } = await open();
    await t.sql`update listings set photos = ${Array.from({ length: 11 }, (_, i) => `p${i}`)} where partner_id = ${partnerId}`;
    const results = await Promise.allSettled([add(partnerId), add(partnerId)]);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    expect((await open()).photos).toHaveLength(12);
    expect(store.files.size).toBe(5);
    await expect(add(partnerId)).rejects.toThrow(/12 photos/);
  });

  it("TC-MEDIA-11 a failed upload leaves nothing half-saved", async () => {
    const { partnerId, photos } = await open();
    store.failAfter = 3;
    await expect(add(partnerId)).rejects.toThrow(/could not be saved/);
    expect(store.files.size).toBe(0);
    expect((await open()).photos).toEqual(photos);
  });

  it("TC-MEDIA-12 changing photos does not block a text edit that is already open", async () => {
    const l = (await getEditableListing(DADA))!;
    const [row] = await t.sql`select * from listings where partner_id = ${l.partnerId}`;
    try {
      const url = await add(l.partnerId);
      await saveListing(l.partnerId, l.version, { ...l.form, area: "Tarkarli", phoneWhatsapp: "98765 43210", tagline: "On the beach", summary: "Four simple rooms in a tiled family house on the beach.", highlights: "On the beach" }, OWNER);
      expect((await open()).photos).toContain(url); // and the text save keeps the photo
    } finally {
      const { id, ...rest } = row;
      await t.sql`update listings set ${t.sql(rest)} where id = ${id}`;
    }
  });
});
