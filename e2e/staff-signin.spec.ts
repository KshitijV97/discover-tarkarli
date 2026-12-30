import { expect, test, type Page } from "@playwright/test";
import { createInvite } from "../scripts/lib/invite.mjs";
import { totpAt, TOTP_PERIOD_MS } from "../src/lib/auth/totp";
import { signInAs, withDb } from "./support";

/**
 * Partner and staff sign-in without Google (ADR 028): invite link → authenticator app → code sign-in,
 * passkeys, and what each kind of account can reach. Real sign-ins through the UI; nothing is minted.
 */

type InviteOpts = { partnerSlug?: string; role?: "owner" | "staff"; platformAdmin?: boolean };
let seq = 0;
const uniqueEmail = (tag: string) => `${tag}-${Date.now()}-${++seq}@e2e.test`;

/** Create an invite, open the link, scan (read the key), confirm the first code. Returns the key. */
async function setUp(page: Page, email: string, opts: InviteOpts): Promise<string> {
  const { token } = await withDb((sql) => createInvite(sql, { email, createdBy: "e2e", ...opts }));
  await page.goto(`/setup/${token}`);
  await expect(page.getByRole("heading", { name: "Set up sign-in" })).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();
  const secret = (await page.getByTestId("totp-secret").textContent())!.replace(/\s/g, "");
  await page.getByLabel(/6-digit code your app now shows/).fill(totpAt(secret, Date.now()));
  await page.getByRole("button", { name: "Finish setup" }).click();
  await expect(page).toHaveURL(/\/signin\?setup=done/);
  await expect(page.getByText("Your authenticator app is set up")).toBeVisible();
  return secret;
}

/** Sign in with the next code (the one used for setup cannot be used again). */
async function signInWithCode(page: Page, email: string, secret: string) {
  await page.goto("/signin");
  const form = page.getByRole("form", { name: "Sign in with authenticator code" });
  await form.getByLabel("Email").fill(email);
  await form.getByLabel(/6-digit code/).fill(totpAt(secret, Date.now() + TOTP_PERIOD_MS));
  await form.getByRole("button", { name: "Sign in with code" }).click();
}

test("TC-E2E-40 Golden Tide owner: invite link, authenticator setup, code sign-in, runs the admin @sanity @mobile", async ({ page }) => {
  const email = uniqueEmail("gtr-owner");
  const secret = await setUp(page, email, { partnerSlug: "golden-tide-retreat", role: "owner" });
  await signInWithCode(page, email, secret);

  await expect(page).toHaveURL(/\/console$/);
  const card = page.getByTestId("console-partner-golden-tide-retreat");
  await expect(card).toBeVisible();
  await expect(page.getByTestId("console-partner-dada-vengurlekars-beach-house")).toHaveCount(0);
  await card.getByRole("link", { name: "Bookings and settings" }).click();

  await expect(page).toHaveURL(/\/admin$/);
  const nav = page.getByRole("navigation", { name: "Admin" });
  await expect(nav.getByRole("link", { name: "Settings" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Partners" })).toHaveCount(0); // cross-Partner switch is platform-only
  expect((await page.goto("/admin/partners"))?.url()).toContain("/account?denied=1");
});

test("TC-E2E-41 Dada's Beach House owner sees only their own Partner and cannot open Golden Tide's admin @sanity", async ({ page }) => {
  const email = uniqueEmail("dada-owner");
  const secret = await setUp(page, email, { partnerSlug: "dada-vengurlekars-beach-house", role: "owner" });
  await signInWithCode(page, email, secret);

  await expect(page).toHaveURL(/\/console$/);
  const card = page.getByTestId("console-partner-dada-vengurlekars-beach-house");
  await expect(card).toBeVisible();
  await expect(card.getByRole("link", { name: "Bookings and settings" })).toHaveCount(0);
  await expect(page.getByTestId("console-partner-golden-tide-retreat")).toHaveCount(0);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/account\?denied=1/);
});

test("TC-E2E-42 platform admin sees every Partner and the Partners switch @sanity", async ({ page }) => {
  const email = uniqueEmail("platform");
  const secret = await setUp(page, email, { platformAdmin: true });
  await signInWithCode(page, email, secret);

  await expect(page).toHaveURL(/\/console$/);
  for (const slug of ["golden-tide-retreat", "dada-vengurlekars-beach-house", "hotel-vedansh"]) {
    await expect(page.getByTestId(`console-partner-${slug}`)).toBeVisible();
  }
  await page.getByRole("link", { name: "List or hide Partners" }).click();
  await expect(page.getByRole("heading", { name: "Partners", level: 1 })).toBeVisible();
});

test("TC-E2E-43 turn on fingerprint sign-in, use it alone, then remove it @sanity @mobile", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "virtual authenticator is a Chromium DevTools feature");
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });

  const email = uniqueEmail("passkey");
  const secret = await setUp(page, email, { partnerSlug: "golden-tide-retreat", role: "staff" });
  await signInWithCode(page, email, secret);
  await expect(page).toHaveURL(/\/console$/);

  // Out of the way until wanted: no nudge in the console, and a closed row on the account page.
  await expect(page.getByRole("link", { name: /passkey|fingerprint/i })).toHaveCount(0);
  await page.goto("/account");
  const row = page.locator("summary", { hasText: "Fingerprint or face sign-in" });
  const add = page.getByRole("button", { name: "Use fingerprint or face on this device" });
  await expect(row).toContainText("Off");
  await expect(add).toBeHidden();
  await row.click();

  // The browser is asked for this device's own sensor, not a QR code or a security key.
  const [res] = await Promise.all([page.waitForResponse("**/api/passkey/register/options"), add.click()]);
  expect((await res.json()).options).toMatchObject({ hints: ["client-device"], authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required" } });
  await expect(page.getByText("Done. Next time")).toBeVisible();
  await expect(row).toContainText("On for 1 device");
  const devices = page.getByRole("list", { name: "Devices with fingerprint sign-in" });
  await expect(devices.getByRole("listitem")).toHaveCount(1);

  // Signed out, the fingerprint alone signs back in: no email, no code.
  await context.clearCookies();
  await page.goto("/signin");
  await page.getByRole("button", { name: "Sign in with fingerprint or face" }).click();
  await expect(page).toHaveURL(/\/console$/);
  const [pk] = await withDb((sql) => sql`select p.last_used_at from passkeys p join users u on u.id = p.user_id where u.email = ${email}`);
  expect(pk.last_used_at).not.toBeNull();

  await page.goto("/account");
  await row.click();
  await devices.getByRole("button", { name: "Remove" }).click();
  await expect(devices).toHaveCount(0);
});

test("TC-E2E-44 wrong codes are refused, a used setup link is dead, and a code works only once", async ({ page }) => {
  const email = uniqueEmail("wrong");
  const { token } = await withDb((sql) => createInvite(sql, { email, partnerSlug: "golden-tide-retreat", role: "staff", createdBy: "e2e" }));
  await page.goto(`/setup/${token}`);
  const secret = (await page.getByTestId("totp-secret").textContent())!.replace(/\s/g, "");
  const right = totpAt(secret, Date.now());
  await page.getByLabel(/6-digit code your app now shows/).fill(right === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "Finish setup" }).click();
  await expect(page.getByRole("form", { name: "Confirm authenticator code" }).getByRole("alert")).toContainText("didn't match");
  await page.getByLabel(/6-digit code your app now shows/).fill(totpAt(secret, Date.now()));
  await page.getByRole("button", { name: "Finish setup" }).click();
  await expect(page).toHaveURL(/\/signin\?setup=done/);

  await page.goto(`/setup/${token}`);
  await expect(page.getByRole("heading", { name: "This setup link has expired" })).toBeVisible();

  const form = page.getByRole("form", { name: "Sign in with authenticator code" });
  await page.goto("/signin");
  await form.getByLabel("Email").fill(email);
  await form.getByLabel(/6-digit code/).fill("123 456");
  await form.getByRole("button", { name: "Sign in with code" }).click();
  await expect(form.getByRole("alert")).toContainText("didn't match");

  // The setup code's step was used up, so the same code cannot sign in.
  const [{ last_step }] = await withDb((sql) => sql`select t.last_step from user_totp t join users u on u.id = t.user_id where u.email = ${email}`);
  const used = totpAt(secret, Number(last_step) * TOTP_PERIOD_MS);
  await form.getByLabel("Email").fill(email);
  await form.getByLabel(/6-digit code/).fill(used);
  await form.getByRole("button", { name: "Sign in with code" }).click();
  await expect(form.getByRole("alert")).toContainText("didn't match");
  await expect(page).toHaveURL(/\/signin/);
});

test("TC-E2E-45 five wrong codes pause code sign-in and say so", async ({ page }) => {
  const email = uniqueEmail("locked");
  const secret = await setUp(page, email, { partnerSlug: "golden-tide-retreat", role: "staff" });
  const wrong = totpAt(secret, Date.now() + TOTP_PERIOD_MS) === "000000" ? "111111" : "000000";
  const form = page.getByRole("form", { name: "Sign in with authenticator code" });
  for (let i = 0; i < 5; i++) {
    await form.getByLabel("Email").fill(email);
    await form.getByLabel(/6-digit code/).fill(wrong);
    await form.getByRole("button", { name: "Sign in with code" }).click();
    await expect(form.getByRole("alert")).toContainText("didn't match");
  }
  await form.getByLabel("Email").fill(email);
  await form.getByLabel(/6-digit code/).fill(totpAt(secret, Date.now() + TOTP_PERIOD_MS));
  await form.getByRole("button", { name: "Sign in with code" }).click();
  await expect(form.getByRole("alert")).toContainText("paused for 15 minutes");
});

test("TC-E2E-46 staff sign-in pages are not indexed and the setup page sends no referrer", async ({ page }) => {
  const { token } = await withDb((sql) => createInvite(sql, { email: uniqueEmail("meta"), platformAdmin: true, createdBy: "e2e" }));
  await page.goto(`/setup/${token}`);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.locator('meta[name="referrer"]')).toHaveAttribute("content", "no-referrer");
  const res = await page.request.post("/api/passkey/login/options", { data: "x=1", headers: { "content-type": "application/x-www-form-urlencoded" } });
  expect(res.status()).toBe(400);
  const reg = await page.request.post("/api/passkey/register/options", { data: {} });
  expect(reg.status()).toBe(401);
});

test("TC-E2E-47 a signed-in account that is then deleted is refused, not bounced between pages", async ({ page }) => {
  const email = uniqueEmail("deleted");
  const secret = await setUp(page, email, { partnerSlug: "golden-tide-retreat", role: "owner" });
  await signInWithCode(page, email, secret);
  await expect(page).toHaveURL(/\/console$/);
  await withDb((sql) => sql`delete from users where email = ${email}`);
  const res = await page.goto("/admin");
  expect(res?.status()).toBe(200);
  await expect(page).toHaveURL(/\/account\?denied=1/);
});

test("TC-E2E-49 a platform admin invites someone from the site, and removes them again @sanity @mobile", async ({ page, context, browser }) => {
  const email = uniqueEmail("ui-invite");
  await signInAs(context, "admin");
  await page.goto("/admin/team");
  const form = page.getByRole("form", { name: "Invite someone" });
  await form.getByLabel("Email").fill(email);
  await form.getByLabel("Partner", { exact: true }).selectOption("hotel-vedansh");
  await form.getByRole("button", { name: "Create invite" }).click();
  const link = (await page.getByTestId("invite-link").textContent())!;
  expect(link).toMatch(/\/setup\/[\w-]{40,}$/);
  await expect(page.getByRole("link", { name: "Share on WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=/);
  await page.getByLabel("WhatsApp number (optional)").fill("98765 43210");
  await expect(page.getByRole("link", { name: "Send on WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/919876543210\?text=/);

  // The invited person, in their own browser, sets up and signs in.
  const theirs = await browser.newContext();
  const p2 = await theirs.newPage();
  await p2.goto(link);
  const secret = (await p2.getByTestId("totp-secret").textContent())!.replace(/\s/g, "");
  await p2.getByLabel(/6-digit code your app now shows/).fill(totpAt(secret, Date.now()));
  await p2.getByRole("button", { name: "Finish setup" }).click();
  await expect(p2).toHaveURL(/\/signin\?setup=done/);
  await signInWithCode(p2, email, secret);
  await expect(p2.getByTestId("console-partner-hotel-vedansh")).toBeVisible();

  await page.reload();
  await expect(page.getByTestId("invite-link")).toHaveCount(0); // shown once
  await page.getByRole("button", { name: `Remove Owner at Hotel Vedansh from ${email}` }).click();
  await expect(page.getByText(email)).toHaveCount(0);
  await p2.goto("/console");
  await expect(p2).toHaveURL(/\/account\?denied=1/);
  await theirs.close();
});

test("TC-E2E-50 only platform admins can open the Team page", async ({ page, context }) => {
  await signInAs(context, "staff");
  await page.goto("/admin/team");
  await expect(page).toHaveURL(/\/account\?denied=1/);
});

test("TC-E2E-56 a Partner account lands on its console, not on a guest's bookings page @mobile", async ({ page, context }) => {
  await signInAs(context, "admin");
  await page.goto("/signin");
  await expect(page).toHaveURL(/\/console$/);
  // "Platform admin" describes the person signed in, never the Partners on the cards.
  await expect(page.getByTestId("console-partner-hotel-vedansh")).toContainText("Hotel Vedansh");
  await expect(page.getByTestId("console-partner-hotel-vedansh")).not.toContainText("Platform admin");
  await page.goto("/account");
  await expect(page.getByRole("link", { name: "Open the console" })).toBeVisible();
  await expect(page.getByText("Upcoming stays")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Plan a stay" })).toHaveCount(0);

  // A guest of its own: the shared one becomes a Partner in the onboarding test.
  const email = uniqueEmail("plain-guest");
  const [{ id }] = await withDb((sql) => sql<{ id: string }[]>`insert into users (email, name) values (${email}, 'Plain Guest') returning id`);
  await context.clearCookies();
  await signInAs(context, { id, email, name: "Plain Guest", role: "guest" });
  await page.goto("/signin");
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole("heading", { name: "Upcoming stays" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open the console" })).toHaveCount(0);
});
