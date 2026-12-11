import { expect, test } from "@playwright/test";
import { bookViaUi, isoDaysFromToday, signInAs, withDb } from "./support";

/**
 * Sanity suite (@sanity): the few journeys that must never break. Required to
 * pass before any PR merges. Keep it under about 2 minutes; everything else
 * goes in the regression specs.
 */

test("TC-E2E-01 home page loads with a way to book @sanity @mobile", async ({ page }) => {
  const res = await page.goto("/");
  expect(res?.status()).toBe(200);
  await expect(page.locator("h1").first()).toBeVisible();
  await expect(page.locator('a[href^="/book"]').filter({ visible: true }).first()).toBeVisible();
});

test("TC-E2E-02 guest books a room end to end and gets a booking reference @sanity @mobile", async ({ page }, info) => {
  const offset = info.project.name === "mobile" ? 40 : 30;
  const checkIn = isoDaysFromToday(offset);
  const checkOut = isoDaysFromToday(offset + 2);
  const url = await bookViaUi(page, { checkIn, checkOut, room: "Coral Room", name: "Sanity Guest" });

  await expect(page.getByRole("heading", { name: "Thank you, Sanity!" })).toBeVisible();
  const reference = (await page.getByText(/^GT-[A-Z0-9]+$/).first().textContent())!.trim();
  await expect(page.getByText("Booking received")).toBeVisible();

  // The booking is stored, confirmed (no payment provider in E2E) and the room is taken.
  const [row] = await withDb((sql) => sql`select status, check_in::text, check_out::text from bookings where reference = ${reference}`);
  expect(row).toMatchObject({ status: "confirmed", check_in: checkIn, check_out: checkOut });
  expect(url).toMatch(/\/booking\/[A-Za-z0-9_-]+/);
});

test("TC-E2E-03 admin is closed to signed-out visitors @sanity", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/signin\?callbackUrl=%2Fadmin/);
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
});

test("TC-E2E-04 admin signs in and sees the overview and bookings @sanity", async ({ page, context }) => {
  await signInAs(context, "admin");
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await expect(page.getByText("Signed in as admin@e2e.test")).toBeVisible();
  await page.goto("/admin/bookings");
  await expect(page.getByRole("heading", { name: "Bookings" })).toBeVisible();
});

test("TC-E2E-05 staff can see bookings but not settings @sanity", async ({ page, context }) => {
  await signInAs(context, "staff");
  await page.goto("/admin/bookings");
  await expect(page.getByRole("heading", { name: "Bookings" })).toBeVisible();
  await page.goto("/admin/settings");
  await expect(page).toHaveURL(/\/account\?denied=1/);
  await expect(page.getByText("That page is for staff only.")).toBeVisible();
});

test("TC-E2E-06 a guest cannot open admin @sanity", async ({ page, context }) => {
  await signInAs(context, "guest");
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/account\?denied=1/);
});

test("TC-E2E-07 partner stays and food pages load @sanity", async ({ page }) => {
  for (const path of ["/stays/golden-tide-retreat", "/food"]) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(200);
    await expect(page.locator("h1").first()).toBeVisible();
  }
});
