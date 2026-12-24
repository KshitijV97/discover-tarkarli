import { expect, test, type Page } from "@playwright/test";
import { bookViaApi, isoDaysFromToday, roomId, signInAs, withDb } from "./support";

/** Staff and admin journeys at /admin (regression). */

async function bookingId(reference: string) {
  const [b] = await withDb((sql) => sql<{ id: string }[]>`select id from bookings where reference = ${reference}`);
  return b.id;
}

async function statusOf(reference: string) {
  const [b] = await withDb((sql) => sql<{ status: string }[]>`select status::text from bookings where reference = ${reference}`);
  return b.status;
}

async function openBooking(page: Page, room: string, fromDays: number, nights = 1) {
  const r = await bookViaApi(page, { checkIn: isoDaysFromToday(fromDays), checkOut: isoDaysFromToday(fromDays + nights), roomId: await roomId(room) });
  expect(r.status).toBe(201);
  await page.goto(`/admin/bookings/${await bookingId(r.json.reference)}`);
  await expect(page.getByText(r.json.reference).first()).toBeVisible();
  return r.json.reference as string;
}

test("TC-E2E-20 staff checks a guest in and out on the day", async ({ page, context }) => {
  await signInAs(context, "staff");
  const ref = await openBooking(page, "Sunset Room", 0);
  await page.getByRole("button", { name: "Check in", exact: true }).click();
  await expect.poll(() => statusOf(ref)).toBe("checked_in");
  await page.reload();
  await page.getByRole("button", { name: "Check out", exact: true }).click();
  await expect.poll(() => statusOf(ref)).toBe("checked_out");
  const id = await bookingId(ref);
  const audit = await withDb((sql) => sql`select action, actor_email from admin_audit_log where entity = 'booking' and entity_id = ${id} order by created_at`);
  expect(audit.map((a) => [a.action, a.actor_email])).toEqual([
    ["booking.check_in", "staff@e2e.test"],
    ["booking.check_out", "staff@e2e.test"],
  ]);
});

test("TC-E2E-21 check-in is not offered before the arrival date", async ({ page, context }) => {
  await signInAs(context, "staff");
  await openBooking(page, "Coral Room", 90);
  await expect(page.getByRole("button", { name: "Check in", exact: true })).toHaveCount(0);
  await expect(page.getByText(/Check-in opens on/)).toBeVisible();
});

test("TC-E2E-22 cancelling a booking frees the room", async ({ page, context }) => {
  await signInAs(context, "admin");
  const ref = await openBooking(page, "Sea Breeze Suite", 95, 2);
  await page.getByRole("button", { name: "Cancel booking…" }).click();
  await page.getByRole("button", { name: "Yes, cancel it" }).click();
  await expect.poll(() => statusOf(ref)).toBe("cancelled");
  const again = await bookViaApi(page, { checkIn: isoDaysFromToday(95), checkOut: isoDaysFromToday(97), roomId: await roomId("Sea Breeze Suite") });
  expect(again.status).toBe(201);
});

test("TC-E2E-23 staff records a desk payment and the balance clears", async ({ page, context }) => {
  await signInAs(context, "staff");
  const ref = await openBooking(page, "Driftwood Room", 100);
  await page.getByLabel("Note (optional)").fill("E2E UPI ref 123");
  await page.getByRole("button", { name: "Record payment" }).click();
  await expect(page.getByText("Fully paid. Nothing is due.")).toBeVisible();
  const [p] = await withDb((sql) => sql`
    select count(*)::int as n from payments p join bookings b on b.id = p.booking_id where b.reference = ${ref}`);
  expect(p.n).toBe(1);
});

test("TC-E2E-24 staff saves booking notes", async ({ page, context }) => {
  await signInAs(context, "staff");
  const ref = await openBooking(page, "Coral Room", 105);
  const notes = page.locator('textarea[name="notes"]');
  await notes.fill("Late arrival, around 10pm");
  await page.getByRole("button", { name: "Save notes" }).click();
  await expect.poll(async () => (await withDb((sql) => sql`select notes from bookings where reference = ${ref}`))[0].notes).toBe("Late arrival, around 10pm");
});

test("TC-E2E-25 the bookings list shows a new booking in its date range", async ({ page, context }) => {
  await signInAs(context, "staff");
  const r = await bookViaApi(page, { checkIn: isoDaysFromToday(110), checkOut: isoDaysFromToday(111), roomId: await roomId("Sunset Room") });
  await page.goto(`/admin/bookings?from=${isoDaysFromToday(109)}&to=${isoDaysFromToday(112)}`);
  await expect(page.getByText(r.json.reference)).toBeVisible();
});

test("TC-E2E-26 admin changes a meal price and it is saved and audited", async ({ page, context }) => {
  await signInAs(context, "admin");
  await page.goto("/admin/settings");
  const field = page.getByLabel("Lunch price (₹ per person)");
  const before = await field.inputValue();
  const next = String(Number(before) + 10);
  await field.fill(next);
  await page.getByRole("button", { name: /^Save meals/ }).click();
  await expect(page.getByRole("status").filter({ hasText: /./ }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Lunch price (₹ per person)")).toHaveValue(next);
  const audit = await withDb((sql) => sql`select count(*)::int as n from admin_audit_log where entity = 'settings' and actor_email = 'admin@e2e.test'`);
  expect(audit[0].n).toBeGreaterThan(0);
  // Put it back so later tests see seeded prices.
  await page.getByLabel("Lunch price (₹ per person)").fill(before);
  await page.getByRole("button", { name: /^Save meals/ }).click();
  await expect(page.getByRole("status").filter({ hasText: /./ }).first()).toBeVisible();
});

test("TC-E2E-27 a room price change applies to new bookings only", async ({ page, context }) => {
  await signInAs(context, "admin");
  const id = await roomId("Driftwood Room");
  const old = await bookViaApi(page, { checkIn: isoDaysFromToday(115), checkOut: isoDaysFromToday(116), roomId: id });
  await page.goto(`/admin/rooms/${id}`);
  await page.getByLabel("Price per night (₹, before GST)").fill("4100");
  await page.getByRole("button", { name: "Save room" }).click();
  await expect.poll(async () => (await withDb((sql) => sql`select base_price::float as p from rooms where id = ${id}`))[0].p).toBe(4100);

  const fresh = await bookViaApi(page, { checkIn: isoDaysFromToday(117), checkOut: isoDaysFromToday(118), roomId: id });
  const subs = await withDb((sql) => sql`select reference, subtotal_amount::float as sub from bookings where reference in (${old.json.reference}, ${fresh.json.reference})`);
  const byRef = Object.fromEntries(subs.map((s) => [s.reference, s.sub]));
  expect(byRef[old.json.reference]).toBe(3900);
  expect(byRef[fresh.json.reference]).toBe(4100);

  // Restore the seeded price.
  await page.goto(`/admin/rooms/${id}`);
  await page.getByLabel("Price per night (₹, before GST)").fill("3900");
  await page.getByRole("button", { name: "Save room" }).click();
  await expect.poll(async () => (await withDb((sql) => sql`select base_price::float as p from rooms where id = ${id}`))[0].p).toBe(3900);
});

test("TC-E2E-28 staff cannot open admin-only pages", async ({ page, context }) => {
  await signInAs(context, "staff");
  for (const path of ["/admin/settings", "/admin/partners", "/admin/rooms", "/admin/settings/notifications", "/admin/settings/theme"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/account\?denied=1/);
  }
});

test("TC-E2E-29 every admin page renders for an admin", async ({ page, context }) => {
  await signInAs(context, "admin");
  for (const path of ["/admin", "/admin/bookings", "/admin/rooms", "/admin/menu", "/admin/notifications", "/admin/partners", "/admin/settings", "/admin/settings/notifications", "/admin/settings/theme"]) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(200);
    await expect(page.locator("h1").first(), path).toBeVisible();
  }
});

test("TC-E2E-61 notification settings leave WhatsApp out, and the WhatsApp reply limit cannot pass 1,000", async ({ page, context }) => {
  await signInAs(context, "admin");
  await page.goto("/admin/settings/notifications");
  await expect(page.getByLabel(/^Use /)).toHaveCount(3);
  await expect(page.getByLabel(/WhatsApp/)).toHaveCount(0);
  await page.getByRole("button", { name: "Save notifications" }).click();
  await expect(page.getByRole("status")).toContainText("Saved");

  const saved = async () => (await withDb((sql) => sql`select (value->>'monthlyLimit')::int as n from settings where key = 'whatsapp'`))[0]?.n;
  await page.goto("/admin/settings");
  const limit = page.getByLabel("Replies a month");
  const form = page.locator("form").filter({ has: limit });
  await limit.fill("5000");
  await form.getByRole("button", { name: /save/i }).click();
  await expect(limit).toHaveAttribute("aria-invalid", "true");
  expect(await saved()).toBeUndefined();
  await limit.fill("900");
  await form.getByRole("button", { name: /save/i }).click();
  await expect.poll(saved).toBe(900);
});
