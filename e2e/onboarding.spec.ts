import { expect, test } from "@playwright/test";
import { signInAs, withDb } from "./support";

/** Partner self-onboarding (ADR 030): apply → review → live. Signed in by minted cookie, as Google is off in E2E. */

test("TC-E2E-51 a business applies, fixes what was asked, is approved and goes live @sanity @mobile", async ({ page, context, browser }, info) => {
  const name = `Sai Boat Trips ${info.project.name} ${Date.now()}`;
  await signInAs(context, "guest");
  await withDb((sql) => sql`delete from partner_applications where user_id = '00000000-0000-4000-8000-0000000000a3'`);
  await withDb((sql) => sql`delete from partner_memberships where user_id = '00000000-0000-4000-8000-0000000000a3'`);

  await page.goto("/");
  await page.getByRole("link", { name: "List your business" }).first().click();
  await page.getByRole("link", { name: "Start or continue your application" }).click();
  const form = page.getByRole("form", { name: "Partner application" });
  await form.getByLabel("Business name").fill(name);
  await form.getByLabel("What kind of business is it?").selectOption("experience");
  await expect(form.getByLabel("Number of rooms (optional)")).toHaveCount(0);
  await form.getByRole("button", { name: "Save for later" }).click();
  await expect(form.getByRole("status")).toContainText("Saved");

  // Coming back finds the draft; sending it half-done marks what is missing and loses nothing.
  await page.reload();
  await expect(form.getByLabel("Business name")).toHaveValue(name);
  await form.getByLabel(/I run this business/).check();
  await form.getByRole("button", { name: "Send application" }).click();
  await expect(form.getByRole("alert")).toContainText("fix the marked fields");
  await expect(form.getByText("Add a WhatsApp number.")).toBeVisible();
  await form.getByLabel("Village or area").fill("Devbag");
  await form.getByLabel("Your name").fill("Sai");
  await form.getByLabel("WhatsApp number").fill("98765 43210");
  await form.getByLabel("One line about it").fill("Backwater and dolphin trips");
  await form.getByLabel("Short description").fill("Two-hour backwater trips from Devbag jetty with a local crew.");
  await form.getByRole("button", { name: "Send application" }).click();
  await expect(page.getByRole("heading", { name: "We have your application" })).toBeVisible();

  const adminCtx = await browser.newContext();
  await signInAs(adminCtx, "admin");
  const admin = await adminCtx.newPage();
  await admin.goto("/admin/applications");
  const card = admin.getByTestId("application").filter({ hasText: name });
  await card.getByRole("button", { name: "Ask for changes" }).click();
  await expect(admin.getByText("Write a note first")).toBeVisible();
  await card.getByLabel(/Note to the applicant/).fill("Please add a starting price.");
  await card.getByRole("button", { name: "Ask for changes" }).click();
  await expect(admin.getByText("was sent back for changes")).toBeVisible();

  await page.reload();
  await expect(page.getByText("Please add a starting price.")).toBeVisible();
  await form.getByLabel(/Prices start from/).fill("500");
  await form.getByLabel(/I run this business/).check();
  await form.getByRole("button", { name: "Send application" }).click();
  await expect(page.getByRole("heading", { name: "We have your application" })).toBeVisible();

  await admin.reload();
  await card.getByRole("button", { name: "Approve and publish" }).click();
  await expect(admin.getByText("is approved and live")).toBeVisible();
  await adminCtx.close();

  // The new Partner has a console, may add a passkey, and has a public page with a counted WhatsApp button.
  await page.reload();
  await page.getByRole("link", { name: "Open your console" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await page.goto("/account");
  await expect(page.locator("summary", { hasText: "Fingerprint or face sign-in" })).toBeVisible();
  await page.goto("/console");
  await page.getByRole("link", { name: "View public page" }).click();
  await expect(page).toHaveURL(/\/local\/sai-boat-trips-/);
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  const href = await page.getByRole("link", { name: "WhatsApp Sai" }).getAttribute("href");
  expect((await page.request.get(href!, { maxRedirects: 0 })).headers()["location"]).toMatch(/^https:\/\/wa\.me\/919876543210/);
  await page.goto("/");
  await expect(page.locator("#local").getByRole("heading", { name })).toBeVisible();
});

test("TC-E2E-52 applying needs a sign-in, and reviewing needs a platform admin", async ({ page, context }) => {
  await page.goto("/partners/apply");
  await expect(page).toHaveURL(/\/signin\?callbackUrl=%2Fpartners%2Fapply/);
  await signInAs(context, "staff");
  await page.goto("/admin/applications");
  await expect(page).toHaveURL(/\/account\?denied=1/);
});
