import type { BrowserContext, Page } from "@playwright/test";
import { encode } from "next-auth/jwt";
import postgres from "postgres";
import { E2E_AUTH_SECRET, E2E_BASE_URL, E2E_CRON_SECRET, E2E_USERS, e2eDatabaseUrls } from "./fixtures.mjs";

export { E2E_CRON_SECRET, E2E_USERS };

const COOKIE = "authjs.session-token"; // Auth.js cookie name on plain http

/**
 * Signs in by minting the same JWT session cookie Auth.js issues after a real
 * sign-in. It needs the E2E AUTH_SECRET, so it only works against the E2E
 * server; there is no test-only route or backdoor in the app.
 */
export async function signInAs(context: BrowserContext, who: keyof typeof E2E_USERS | { id: string; email: string; name: string; role: string }) {
  const u = typeof who === "string" ? E2E_USERS[who] : who;
  const value = await encode({
    salt: COOKIE,
    secret: E2E_AUTH_SECRET,
    token: { uid: u.id, role: u.role, console: u.role === "admin", name: u.name, email: u.email, sub: u.id },
  });
  await context.addCookies([{ name: COOKIE, value, url: E2E_BASE_URL, httpOnly: true, sameSite: "Lax" }]);
}

/** YYYY-MM-DD, `days` from today in IST. Each test uses its own window so bookings never collide. */
export function isoDaysFromToday(days: number): string {
  const now = new Date(Date.now() + 5.5 * 3600_000); // IST wall clock
  now.setUTCDate(now.getUTCDate() + days);
  return now.toISOString().slice(0, 10);
}

/** A valid-looking Indian mobile that is not a real subscriber pattern we care about (no messages are sent in E2E). */
export const TEST_PHONE = "9876500000";

/**
 * Books through the real UI: dates come from the URL (step 1 opens on rooms),
 * then rooms → meals → details → confirm. Returns the manage page URL.
 */
export async function bookViaUi(page: Page, opts: { checkIn: string; checkOut: string; room: string; name?: string; email?: string }) {
  await page.goto(`/book?checkIn=${opts.checkIn}&checkOut=${opts.checkOut}`);
  const card = page.locator("article").filter({ has: page.getByRole("heading", { name: opts.room, exact: true }) });
  await card.getByRole("button", { name: "Select room" }).click();
  await clickNext(page, "Plan meals");
  await clickNext(page, "Guest details");
  await page.getByLabel("Full name").fill(opts.name ?? "E2E Guest");
  await page.getByLabel("Mobile (WhatsApp)").fill(TEST_PHONE);
  await page.getByLabel("Email").fill(opts.email ?? "guest@e2e.test");
  await clickNext(page, "Confirm booking");
  await page.waitForURL(/\/booking\/[^/?]+/);
  return page.url();
}

/** The flow has a desktop and a mobile nav button with the same label; click the visible one. */
export async function clickNext(page: Page, label: string) {
  await page.getByRole("button", { name: label, exact: true }).filter({ visible: true }).first().click();
}

/** Books straight through the API (for setting up state quickly). */
export async function bookViaApi(page: Page, body: { checkIn: string; checkOut: string; roomId: string; guests?: number }) {
  const res = await page.request.post("/api/bookings", {
    data: {
      checkIn: body.checkIn,
      checkOut: body.checkOut,
      rooms: [{ roomId: body.roomId, guests: body.guests ?? 2 }],
      meals: [],
      guest: { name: "API Guest", phone: TEST_PHONE, email: "api@e2e.test" },
    },
  });
  return { status: res.status(), json: await res.json() };
}

/** Direct access to the E2E database, for setup and for asserting what the app stored. */
export async function withDb<T>(fn: (sql: postgres.Sql) => Promise<T>): Promise<T> {
  const sql = postgres(e2eDatabaseUrls().db, { max: 1, onnotice: () => {} });
  try { return await fn(sql); } finally { await sql.end(); }
}

/** Seeded room id by name. */
export async function roomId(name: string): Promise<string> {
  return withDb(async (sql) => {
    const [r] = await sql<{ id: string }[]>`select id from rooms where name = ${name}`;
    if (!r) throw new Error(`No room named ${name}`);
    return r.id;
  });
}
