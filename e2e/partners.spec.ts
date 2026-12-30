import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { E2E_CRON_SECRET, signInAs, withDb } from "./support";

/** Partner listings, tap tracking and platform endpoints (regression). */

const DADA = "dada-vengurlekars-beach-house";
const BROWSER_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36";

const taps = async (channel: "whatsapp" | "call") =>
  (await withDb((sql) => sql`select count(*)::int as n from usage_events
    where partner_id = '00000000-0000-4000-8000-000000000002' and meter = 'enquiry_click' and channel = ${channel}`))[0].n as number;

test("TC-E2E-30 every Partner stay page loads", async ({ page }) => {
  for (const slug of ["golden-tide-retreat", DADA, "hotel-vedansh"]) {
    const res = await page.goto(`/stays/${slug}`);
    expect(res?.status(), slug).toBe(200);
    await expect(page.locator("h1").first()).toBeVisible();
  }
});

test("TC-E2E-48 Golden Tide's card offers both online booking and WhatsApp", async ({ page, request }) => {
  await page.goto("/");
  const card = page.locator("article").filter({ has: page.getByRole("heading", { name: "Golden Tide Retreat" }) });
  await expect(card.getByRole("link", { name: "Book online" })).toHaveAttribute("href", "/book");
  const href = await card.getByRole("link", { name: "WhatsApp" }).getAttribute("href");
  const res = await request.get(href!, { maxRedirects: 0, headers: { "user-agent": BROWSER_UA, "x-forwarded-for": "203.0.113.42" } });
  expect(res.headers()["location"]).toMatch(/^https:\/\/wa\.me\/917028846840\?/);
});

test("TC-UI-13 buttons on the stay cards fit on one line @mobile", async ({ page }) => {
  await page.goto("/");
  for (const name of ["Golden Tide Retreat", "Dada Vengurlekar's Beach House", "Hotel Vedansh"]) {
    const card = page.locator("article").filter({ has: page.getByRole("heading", { name }) });
    const buttons = card.locator("a.rounded-pill");
    for (const b of await buttons.all()) {
      const fits = await b.evaluate((el) => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().height < 60);
      expect(fits, `${name}: ${await b.textContent()}`).toBe(true);
    }
  }
});

test("TC-E2E-31 a WhatsApp tap redirects to wa.me and is counted once", async ({ request }) => {
  const before = await taps("whatsapp");
  const res = await request.get(`/go/wa/${DADA}?src=detail`, { maxRedirects: 0, headers: { "user-agent": BROWSER_UA, "x-forwarded-for": "203.0.113.31" } });
  expect(res.status()).toBe(302);
  expect(res.headers()["location"]).toMatch(/^https:\/\/wa\.me\//);
  await expect.poll(() => taps("whatsapp")).toBe(before + 1);
  // A bot, or a HEAD request, is redirected but not counted.
  await request.get(`/go/wa/${DADA}`, { maxRedirects: 0, headers: { "user-agent": "Googlebot/2.1", "x-forwarded-for": "203.0.113.32" } });
  expect(await taps("whatsapp")).toBe(before + 1);
});

test("TC-E2E-32 the Call buttons use the counted link, which opens the phone", async ({ page, request }) => {
  await page.goto("/");
  const card = page.locator("article").filter({ has: page.getByRole("heading", { name: "Dada Vengurlekar's Beach House" }) });
  await expect(card.getByRole("link", { name: "Call", exact: true })).toHaveAttribute("href", `/go/call/${DADA}?src=card`);

  await page.goto(`/stays/${DADA}`);
  const button = page.locator("article").getByRole("link", { name: "Call", exact: true });
  await expect(button).toHaveAttribute("href", `/go/call/${DADA}?src=detail`);

  const before = await taps("call");
  const res = await request.get((await button.getAttribute("href"))!, { maxRedirects: 0, headers: { "user-agent": BROWSER_UA, "x-forwarded-for": "203.0.113.33" } });
  expect(res.status()).toBe(302);
  expect(res.headers()["location"]).toMatch(/^tel:\+?\d+/);
  await expect.poll(() => taps("call")).toBe(before + 1);
});

test("TC-E2E-33 tap links cannot be used as an open redirect", async ({ request }) => {
  for (const path of ["/go/wa/not-a-partner", "/go/sms/" + DADA, "/go/wa/https%3A%2F%2Fevil.example"]) {
    const res = await request.get(path, { maxRedirects: 0, headers: { "user-agent": BROWSER_UA } });
    expect(res.status(), path).toBe(404);
  }
});

test("TC-E2E-34 admin hides a Partner and lists it again", async ({ page, context }) => {
  await signInAs(context, "admin");
  await page.goto("/admin/partners");
  const card = page.locator("div").filter({ has: page.getByText("Hotel Vedansh", { exact: true }) }).filter({ has: page.getByRole("button") }).last();
  await card.getByRole("button", { name: "Hide from the site" }).click();
  await expect(card.getByRole("button", { name: "List on the site" })).toBeVisible();

  const hidden = await page.request.get("/stays/hotel-vedansh");
  expect(hidden.status()).toBe(404);
  const tap = await page.request.get("/go/wa/hotel-vedansh", { maxRedirects: 0 });
  expect(tap.status()).toBe(404);

  await card.getByRole("button", { name: "List on the site" }).click();
  await expect(card.getByRole("button", { name: "Hide from the site" })).toBeVisible();
  expect((await page.request.get("/stays/hotel-vedansh")).status()).toBe(200);
});

test("TC-E2E-35 unknown pages are 404 and robots.txt is served", async ({ request }) => {
  expect((await request.get("/this-page-does-not-exist")).status()).toBe(404);
  expect((await request.get("/stays/not-a-partner")).status()).toBe(404);
  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toMatch(/User-Agent/i);
});

test("TC-E2E-36 cron endpoints need the secret, and run with it", async ({ request }) => {
  expect((await request.get("/api/cron/daily")).status()).toBe(401);
  expect((await request.get("/api/cron/daily", { headers: { authorization: "Bearer wrong" } })).status()).toBe(401);
  const ok = await request.get("/api/cron/daily", { headers: { authorization: `Bearer ${E2E_CRON_SECRET}` } });
  expect(ok.status()).toBe(200);
  const notif = await request.get("/api/cron/notifications", { headers: { authorization: `Bearer ${E2E_CRON_SECRET}` } });
  expect(notif.status()).toBe(200);
});

test("TC-E2E-37 notifications for a booking are logged, never sent, in E2E", async () => {
  // Every booking so far queued notifications; with no channel credentials they are skipped, not failed.
  const rows = await withDb((sql) => sql`select status::text, count(*)::int as n from notifications group by status`);
  const byStatus = Object.fromEntries(rows.map((r) => [r.status, r.n]));
  expect(byStatus.sent ?? 0).toBe(0);
  expect(byStatus.failed ?? 0).toBe(0);
});

test("TC-E2E-62 opening a listing counts one view, and its owner sees it in the console @mobile", async ({ page, context }, info) => {
  const slug = `view-me-${info.project.name}-${Date.now()}`;
  await withDb(async (sql) => {
    const [p] = await sql`insert into partners (slug, name, partner_type, status) values (${slug}, 'View Me Homestay', 'stay', 'active') returning id`;
    await sql`insert into listings (partner_id, partner_type, title, tagline, summary, area, phone_whatsapp, status, sort_order)
              values (${p.id}, 'stay', 'View Me Homestay', 'A line', 'A description that is long enough to pass.', 'Devbag', '+919876543210', 'published', 902)`;
    await sql`insert into partner_memberships (partner_id, user_id, role) values (${p.id}, '00000000-0000-4000-8000-0000000000a3', 'owner') on conflict do nothing`;
  });
  const open = async (path: string) => {
    const sent = page.waitForResponse((r) => r.url().includes("/api/views/"));
    await page.goto(path);
    expect((await sent).status()).toBe(204);
  };
  try {
    await open(`/stays/${slug}`);
    await open("/stays/golden-tide-retreat"); // its page is built differently, and counts too
    await signInAs(context, "guest");
    await page.goto("/console");
    const card = page.getByTestId(`console-partner-${slug}`);
    await expect(card.getByText("Page views").locator("..").locator("dd")).toHaveText("1");
    await expect(card.getByText("WhatsApp and call taps").locator("..").locator("dd")).toHaveText("0");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath("console.png") });
  } finally {
    await withDb(async (sql) => {
      await sql`delete from partners where slug = ${slug}`;
    });
  }
});

test("TC-E2E-54 an owner edits their own listing from the console and it is public at once @sanity @mobile", async ({ page, context }, info) => {
  const slug = `edit-me-${info.project.name}-${Date.now()}`;
  await withDb(async (sql) => {
    const [p] = await sql`insert into partners (slug, name, partner_type, status) values (${slug}, 'Edit Me Homestay', 'stay', 'active') returning id`;
    await sql`insert into listings (partner_id, partner_type, title, tagline, summary, area, phone_whatsapp, status, sort_order)
              values (${p.id}, 'stay', 'Edit Me Homestay', 'Old line', 'An old description that is long enough to pass.', 'Devbag', '+919876543210', 'published', 900)`;
    await sql`insert into partner_memberships (partner_id, user_id, role) values (${p.id}, '00000000-0000-4000-8000-0000000000a3', 'owner') on conflict do nothing`;
  });
  try {
    await signInAs(context, "guest");
    await page.goto("/console");
    await page.getByTestId(`console-partner-${slug}`).getByRole("link", { name: "Edit listing" }).click();
    const form = page.getByRole("form", { name: "Edit listing" });

    await form.getByLabel(/Lowest price per night/).fill("cheap");
    await form.getByLabel("One line about it").fill("Mango trees and a quiet lane");
    await form.getByRole("button", { name: "Save changes" }).click();
    await expect(form.getByText("Enter rupees, for example 2500.")).toBeVisible();
    await expect(form.getByLabel("One line about it")).toHaveValue("Mango trees and a quiet lane"); // nothing typed is lost

    await form.getByLabel(/Lowest price per night/).fill("2500");
    await form.getByLabel("More details (optional)").fill("First paragraph.\n\nSecond paragraph.");
    await form.getByRole("button", { name: "Save changes" }).click();
    await expect(form.getByRole("status")).toContainText("Saved");
    // A second save from the same screen works: it starts from the version just saved.
    await form.getByLabel("Number of rooms (optional)").fill("3");
    await form.getByRole("button", { name: "Save changes" }).click();
    await expect.poll(() => withDb(async (sql) => (await sql`select l.room_count from listings l join partners p on p.id = l.partner_id where p.slug = ${slug}`)[0].room_count)).toBe(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await page.goto(`/stays/${slug}`);
    await expect(page.getByText("Mango trees and a quiet lane")).toBeVisible();
    await expect(page.getByText(/From ₹2,500/)).toBeVisible();
    await expect(page.getByText("Second paragraph.", { exact: true })).toBeVisible(); // still its own paragraph

    // Someone else's listing is out of reach.
    await page.goto("/console/hotel-vedansh/listing");
    await expect(page).toHaveURL(/\/account\?denied=1/);
  } finally {
    // Audit rows keep a Partner from being deleted, so hide it and drop the access.
    await withDb(async (sql) => {
      await sql`delete from partner_memberships where partner_id = (select id from partners where slug = ${slug})`;
      await sql`update partners set status = 'suspended' where slug = ${slug}`;
    });
  }
});

test("TC-E2E-55 an owner adds, orders and removes photos from the console @sanity @mobile", async ({ page, context }, info) => {
  const slug = `photo-me-${info.project.name}-${Date.now()}`;
  await withDb(async (sql) => {
    const [p] = await sql`insert into partners (slug, name, partner_type, status) values (${slug}, 'Photo Me Homestay', 'stay', 'active') returning id`;
    await sql`insert into listings (partner_id, partner_type, title, tagline, summary, area, phone_whatsapp, status, sort_order)
              values (${p.id}, 'stay', 'Photo Me Homestay', 'A line', 'A description that is long enough to pass.', 'Devbag', '+919876543210', 'published', 901)`;
    await sql`insert into partner_memberships (partner_id, user_id, role) values (${p.id}, '00000000-0000-4000-8000-0000000000a3', 'owner') on conflict do nothing`;
  });
  const picture = (background: string) => sharp({ create: { width: 3000, height: 2000, channels: 3, background } }).jpeg().toBuffer();
  const saved = () => withDb(async (sql) => (await sql`select l.photos from listings l join partners p on p.id = l.partner_id where p.slug = ${slug}`)[0].photos as string[]);
  try {
    await signInAs(context, "guest");
    await page.goto("/console");
    await page.getByTestId(`console-partner-${slug}`).getByRole("link", { name: "Photos" }).click();
    await page.getByLabel("Choose photos").setInputFiles([
      { name: "sea.jpg", mimeType: "image/jpeg", buffer: await picture("#3388aa") },
      { name: "notes.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a photo") },
      { name: "room.jpg", mimeType: "image/jpeg", buffer: await picture("#aa8833") },
    ]);
    // One bad file is named and does not lose the others.
    await expect(page.getByRole("status")).toHaveText("2 photos added.");
    await expect(page.getByText(/notes\.jpg: this photo could not be opened/)).toBeVisible();
    const photos = page.getByTestId("listing-photo");
    await expect(photos).toHaveCount(2);
    await expect.poll(() => photos.first().locator("img").evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(800);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const [sea, room] = await saved();

    // By keyboard.
    await photos.nth(1).getByRole("button", { name: "Make cover" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status")).toHaveText("This is now the cover photo.");
    expect(await saved()).toEqual([room, sea]);

    await page.goto(`/stays/${slug}`);
    await expect(page.getByRole("img", { name: "Photo Me Homestay, Devbag" })).toHaveAttribute("src", room.replace(".webp", "-1800.webp"));
    await expect(page.getByRole("img", { name: "Photo Me Homestay, photo 2" })).toBeVisible();

    await page.goto(`/console/${slug}/photos`);
    await photos.nth(0).getByRole("button", { name: "Remove" }).click();
    await photos.nth(0).getByRole("button", { name: "Yes, remove it" }).click();
    await expect(photos).toHaveCount(1);
    expect(await saved()).toEqual([sea]);
    expect((await page.request.get(room)).status()).toBe(404); // the file is gone too
    expect((await page.request.get(sea)).status()).toBe(200);

    // Someone else's photos are out of reach.
    await page.goto("/console/hotel-vedansh/photos");
    await expect(page).toHaveURL(/\/account\?denied=1/);
  } finally {
    await withDb(async (sql) => {
      await sql`delete from partner_memberships where partner_id = (select id from partners where slug = ${slug})`;
      await sql`update partners set status = 'suspended' where slug = ${slug}`;
    });
  }
});
