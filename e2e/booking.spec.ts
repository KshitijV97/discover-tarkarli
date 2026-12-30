import { expect, test } from "@playwright/test";
import { bookViaApi, bookViaUi, clickNext, isoDaysFromToday, roomId, signInAs, withDb } from "./support";

/** Guest booking journeys (regression). Each test uses its own date window. */

test("TC-E2E-10 guest details are validated before booking", async ({ page }) => {
  await page.goto(`/book?checkIn=${isoDaysFromToday(50)}&checkOut=${isoDaysFromToday(51)}`);
  const card = page.locator("article").filter({ has: page.getByRole("heading", { name: "Sunset Room", exact: true }) });
  await card.getByRole("button", { name: "Select room" }).click();
  await clickNext(page, "Continue");
  await page.getByLabel("Full name").fill("A");
  await page.getByLabel("Mobile (WhatsApp)").fill("123");
  await page.getByLabel("Email").fill("not-an-email");
  await clickNext(page, "Confirm booking");
  await expect(page.getByText("Please enter your name")).toBeVisible();
  await expect(page.getByText("Enter a valid mobile number")).toBeVisible();
  await expect(page.getByText("Enter a valid email")).toBeVisible();
  await expect(page).toHaveURL(/\/book/);
});

test("TC-E2E-11 a booked room shows as not available for overlapping dates", async ({ page }) => {
  const checkIn = isoDaysFromToday(55);
  const checkOut = isoDaysFromToday(57);
  const r = await bookViaApi(page, { checkIn, checkOut, roomId: await roomId("Driftwood Room") });
  expect(r.status).toBe(201);

  // One night overlapping the existing stay.
  await page.goto(`/book?checkIn=${isoDaysFromToday(56)}&checkOut=${isoDaysFromToday(58)}`);
  const card = page.locator("article").filter({ has: page.getByRole("heading", { name: "Driftwood Room", exact: true }) });
  await expect(card.getByText("Not available for these dates")).toBeVisible();
  // Back-to-back (check-in on the other stay's check-out day) is allowed.
  await page.goto(`/book?checkIn=${checkOut}&checkOut=${isoDaysFromToday(59)}`);
  await expect(card.getByRole("button", { name: "Select room" })).toBeEnabled();
});

test("TC-E2E-12 two guests racing for the same room: one wins, the other gets 409", async ({ page }) => {
  const room = await roomId("Sunset Room");
  const body = { checkIn: isoDaysFromToday(60), checkOut: isoDaysFromToday(62), roomId: room };
  const results = await Promise.all([bookViaApi(page, body), bookViaApi(page, body), bookViaApi(page, body)]);
  const statuses = results.map((r) => r.status).sort();
  expect(statuses).toEqual([201, 409, 409]);
});

test("TC-E2E-13 the server prices the booking; client-sent totals are ignored", async ({ page }) => {
  const room = await roomId("Coral Room");
  const res = await page.request.post("/api/bookings", {
    data: {
      checkIn: isoDaysFromToday(65), checkOut: isoDaysFromToday(67),
      rooms: [{ roomId: room, guests: 2, pricePerNight: 1 }],
      meals: [], total: 1, deposit: 0,
      guest: { name: "Tamper Guest", phone: "9876500000", email: "tamper@e2e.test" },
    },
  });
  expect(res.status()).toBe(201);
  const { reference } = await res.json();
  const [b] = await withDb((sql) => sql`select subtotal_amount::float as sub, total_amount::float as total from bookings where reference = ${reference}`);
  expect(b.sub).toBe(4200 * 2); // seeded Coral Room price, 2 nights
  expect(b.total).toBe(b.sub); // the seeded Partner is not registered for GST
});

test("TC-E2E-53 a Partner without GST registration never shows or adds GST", async ({ page }) => {
  await page.goto(`/book?checkIn=${isoDaysFromToday(72)}&checkOut=${isoDaysFromToday(73)}`);
  await expect(page.getByText("per night").first()).toBeVisible();
  await expect(page.getByText(/GST/)).toHaveCount(0);

  const booked = await bookViaApi(page, { checkIn: isoDaysFromToday(72), checkOut: isoDaysFromToday(73), roomId: await roomId("Coral Room") });
  await page.goto(booked.json.manageUrl);
  await expect(page.getByText("Balance at property")).toBeVisible();
  await expect(page.getByText(/GST/)).toHaveCount(0);
});

test("TC-E2E-14 invalid stays are refused by the API", async ({ page }) => {
  const room = await roomId("Coral Room");
  const past = await bookViaApi(page, { checkIn: isoDaysFromToday(-2), checkOut: isoDaysFromToday(-1), roomId: room });
  expect(past.status).toBeGreaterThanOrEqual(400);
  expect(past.status).toBeLessThan(500);
  const reversed = await bookViaApi(page, { checkIn: isoDaysFromToday(70), checkOut: isoDaysFromToday(69), roomId: room });
  expect(reversed.status).toBeGreaterThanOrEqual(400);
  expect(reversed.status).toBeLessThan(500);
  const tooMany = await bookViaApi(page, { checkIn: isoDaysFromToday(70), checkOut: isoDaysFromToday(71), roomId: room, guests: 9 });
  expect(tooMany.status).toBeGreaterThanOrEqual(400);
  expect(tooMany.status).toBeLessThan(500);
});

test("TC-E2E-15 guest books two rooms with dinner and the total includes both", async ({ page }) => {
  await page.goto(`/book?checkIn=${isoDaysFromToday(75)}&checkOut=${isoDaysFromToday(77)}`);
  for (const name of ["Coral Room", "Driftwood Room"]) {
    const card = page.locator("article").filter({ has: page.getByRole("heading", { name, exact: true }) });
    await card.getByRole("button", { name: "Select room" }).click();
    await expect(card.getByRole("button", { name: "Remove" })).toBeVisible();
  }
  await clickNext(page, "Add meals");
  await page.getByRole("button", { name: "Dinner for everyone, every night" }).click();
  await clickNext(page, "Continue");
  await page.getByLabel("Full name").fill("Family Guest");
  await page.getByLabel("Mobile (WhatsApp)").fill("9876500000");
  await page.getByLabel("Email").fill("family@e2e.test");
  await clickNext(page, "Confirm booking");
  await page.waitForURL(/\/booking\//);
  const reference = (await page.getByText(/^GT-[A-Z0-9]+$/).first().textContent())!.trim();
  const rows = await withDb((sql) => sql`
    select b.num_guests, b.subtotal_amount::float as sub,
           (select count(*)::int from booking_rooms br where br.booking_id = b.id) as rooms,
           (select coalesce(sum(quantity), 0)::int from booking_meals bm where bm.booking_id = b.id and bm.meal_type = 'dinner') as dinners
    from bookings b where b.reference = ${reference}`);
  expect(rows[0]).toMatchObject({ num_guests: 4, rooms: 2, dinners: 8 }); // 4 guests × 2 nights
  expect(rows[0].sub).toBeGreaterThan((4200 + 3900) * 2);
});

test("TC-E2E-16 guest changes meals later from the private booking link", async ({ page }) => {
  await bookViaUi(page, { checkIn: isoDaysFromToday(80), checkOut: isoDaysFromToday(82), room: "Sea Breeze Suite", name: "Meal Guest" });
  const reference = (await page.getByText(/^GT-[A-Z0-9]+$/).first().textContent())!.trim();
  await page.getByRole("button", { name: /^Increase Dinner on / }).first().click();
  await page.getByRole("button", { name: "Save meals" }).click();
  await expect(page.getByRole("button", { name: "Save meals" })).toBeDisabled();
  const [m] = await withDb((sql) => sql`
    select coalesce(sum(bm.quantity), 0)::int as dinners from booking_meals bm
    join bookings b on b.id = bm.booking_id where b.reference = ${reference} and bm.meal_type = 'dinner'`);
  expect(m.dinners).toBe(1);
  await page.reload();
  await expect(page.getByRole("button", { name: "Save meals" })).toBeDisabled();
});

test("TC-E2E-17 an unknown booking link is a 404", async ({ page }) => {
  const res = await page.goto("/booking/not-a-real-token-123456");
  expect(res?.status()).toBe(404);
});

test("TC-E2E-18 a signed-in guest sees their booking on /account", async ({ page, context }) => {
  await signInAs(context, "guest");
  await bookViaUi(page, { checkIn: isoDaysFromToday(85), checkOut: isoDaysFromToday(86), room: "Coral Room", name: "E2E Guest" });
  const reference = (await page.getByText(/^GT-[A-Z0-9]+$/).first().textContent())!.trim();
  await page.goto("/account");
  await expect(page.getByText(reference)).toBeVisible();
});

test("TC-UI-09 the cancellation and pet policy is readable before and after booking @mobile", async ({ page }, info) => {
  const policy = "Cancellation and pet policy";
  const heading = { name: policy, level: 1 } as const;
  const offset = info.project.name === "mobile" ? 94 : 90;

  await page.goto("/");
  await page.locator("footer").getByRole("link", { name: policy }).click();
  await expect(page.getByRole("heading", heading)).toBeVisible();
  const refundFor = (when: string) => page.locator("dl > div").filter({ hasText: when }).locator("dd");
  await expect(refundFor("7 days or more before check-in")).toHaveText("Full refund of your deposit");
  await expect(refundFor("3 to 6 days before check-in")).toHaveText("50% of your deposit");
  await expect(refundFor("Less than 3 days before check-in, or no-show")).toHaveText("No refund");
  await expect(page.getByText("If your pet makes anything dirty or breaks anything, we may charge you extra for it.")).toBeVisible();

  await page.goto("/stays/golden-tide-retreat");
  await expect(page.getByRole("link", { name: "Read the pet policy" })).toHaveAttribute("href", "/stays/golden-tide-retreat/policies");

  // On the details step it opens in a new tab, so what the guest typed is kept.
  await page.goto(`/book?checkIn=${isoDaysFromToday(offset)}&checkOut=${isoDaysFromToday(offset + 2)}`);
  await page.getByRole("button", { name: "Select room" }).first().click();
  await clickNext(page, "Continue");
  await page.getByLabel("Full name").fill("Policy Guest");
  const [tab] = await Promise.all([page.waitForEvent("popup"), page.locator("main").getByRole("link", { name: policy }).click()]);
  await expect(tab.getByRole("heading", heading)).toBeVisible();
  await tab.close();
  await expect(page.getByLabel("Full name")).toHaveValue("Policy Guest");
  await page.getByLabel("Mobile (WhatsApp)").fill("9876500000");
  await page.getByLabel("Email").fill("policy@e2e.test");
  await clickNext(page, "Confirm booking");
  await page.waitForURL(/\/booking\//);

  await page.locator("main").getByRole("link", { name: policy }).click();
  await expect(page.getByRole("heading", heading)).toBeVisible();
});

test("TC-UI-10 the policy stays readable while Golden Tide is hidden, because existing bookings stay valid", async ({ request }) => {
  const setStatus = (status: string) => withDb((sql) => sql`update partners set status = ${status} where slug = 'golden-tide-retreat'`);
  await setStatus("suspended");
  try {
    expect((await request.get("/stays/golden-tide-retreat")).status()).toBe(404);
    // The footer links here from every page, so it must not be a dead link.
    expect(await (await request.get("/travel-agents")).text()).toContain("Agent bookings are paused");
    expect((await request.get("/stays/golden-tide-retreat/policies")).status()).toBe(200);
  } finally {
    await setStatus("active");
  }
});

test("TC-UI-12 the privacy policy is public, and linked wherever we ask for details @mobile", async ({ page }) => {
  await page.goto("/");
  const footer = page.locator("footer").getByRole("link", { name: "Privacy policy" });
  await expect(footer).toHaveAttribute("href", "/privacy");
  await page.goto("/signin");
  await expect(page.locator("main").getByRole("link", { name: "privacy policy" })).toHaveAttribute("href", "/privacy");

  const res = await page.goto("/privacy");
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: "Privacy policy" })).toBeVisible();
  // Google asks for this before other people may sign in with it.
  await expect(page.getByRole("heading", { name: "When you sign in with Google" })).toBeVisible();
  await expect(page.locator("main").locator('a[href^="mailto:"]')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("TC-E2E-57 rooms of one type are one card; the guest picks how many, and meals stay one tap away @sanity @mobile", async ({ page }, info) => {
  const offset = info.project.name === "mobile" ? 124 : 120;
  const ids = await withDb((sql) => sql<{ id: string }[]>`
    insert into rooms (partner_id, name, room_type, slug, base_price, max_occupancy, sort_order)
    select '00000000-0000-4000-8000-000000000001', 'Garden ' || n, 'E2E garden room', 'e2e-garden-' || ${offset}::text || '-' || n, 3000, 2, 90 from generate_series(1, 3) n
    returning id`);
  try {
    const checkIn = isoDaysFromToday(offset);
    const checkOut = isoDaysFromToday(offset + 1);
    expect((await bookViaApi(page, { checkIn, checkOut, roomId: ids[0].id })).status).toBe(201);
    await page.goto(`/book?checkIn=${checkIn}&checkOut=${checkOut}`);

    const card = page.locator("article").filter({ has: page.getByRole("heading", { name: "E2E garden room", exact: true }) });
    await expect(card).toHaveCount(1);
    await expect(card.getByText("2 rooms free")).toBeVisible();
    const button = (name: string) => page.getByRole("button", { name, exact: true }).filter({ visible: true });
    await expect(button("Select a room to continue")).toBeDisabled();
    await expect(button("Add meals")).toHaveCount(0);

    // Both buttons are on screen as soon as a room is chosen, without scrolling.
    await card.getByRole("button", { name: "Select room" }).click();
    await expect(button("Continue")).toBeInViewport({ ratio: 1 });
    await expect(button("Add meals")).toBeInViewport({ ratio: 1 });

    await card.getByRole("button", { name: "Increase E2E garden room rooms" }).click();
    await expect(card.getByRole("button", { name: "Increase E2E garden room rooms" })).toBeDisabled(); // the third is taken
    await button("Add meals").click();
    await page.getByRole("button", { name: "Dinner for everyone, every night" }).click();
    await button("Continue").click();
    await page.getByLabel("Full name").fill("Type Guest");
    await page.getByLabel("Mobile (WhatsApp)").fill("9876500000");
    await page.getByLabel("Email").fill("type@e2e.test");
    await button("Confirm booking").click();
    await page.waitForURL(/\/booking\//);
    await expect(page.getByText("E2E garden room (Garden 2), E2E garden room (Garden 3)")).toBeVisible();
    const reference = (await page.getByText(/^GT-[A-Z0-9]+$/).first().textContent())!.trim();
    const [b] = await withDb((sql) => sql`
      select b.num_guests, (select count(*)::int from booking_rooms br where br.booking_id = b.id) as rooms from bookings b where b.reference = ${reference}`);
    expect(b).toMatchObject({ num_guests: 4, rooms: 2 });
  } finally {
    await withDb((sql) => sql`update rooms set active = false where id in ${sql(ids.map((r) => r.id))}`);
  }
});
