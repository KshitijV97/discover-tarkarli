import { expect, test, type Page } from "@playwright/test";
import { signInAs, withDb } from "./support";

/** What search engines and AI assistants read, the guides, and the pages for agents and Partners. */

const facts = async (page: Page) =>
  (await page.locator('script[type="application/ld+json"]').allTextContents()).flatMap((s) => JSON.parse(s)) as Record<string, unknown>[];
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test("TC-E2E-63 the sitemap lists only pages that open, and robots.txt points to it", async ({ request }) => {
  expect(await (await request.get("/robots.txt")).text()).toContain("Sitemap: https://discovertarkarli.com/sitemap.xml");
  const xml = await (await request.get("/sitemap.xml")).text();
  const paths = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  expect(paths).toEqual(expect.arrayContaining(["/", "/stays/golden-tide-retreat", "/guides/sindhudurg-fort", "/travel-agents"]));
  for (const p of paths) {
    const res = await request.get(p);
    expect(res.status(), p).toBe(200);
    const html = await res.text();
    expect(html, p).toContain(`rel="canonical" href="https://discovertarkarli.com${p === "/" ? "" : p}"`);
    expect(html, p).not.toContain('name="robots" content="noindex');
  }
});

test("TC-E2E-64 pages carry their facts for search engines, and llms.txt lists the stays", async ({ page, request }) => {
  await page.goto("/stays/golden-tide-retreat");
  const stay = await facts(page);
  expect(stay.find((f) => f["@type"] === "LodgingBusiness")).toMatchObject({ name: "Golden Tide Retreat", petsAllowed: true });
  await expect(page.getByText("Can I bring my pet?")).toBeVisible();
  expect(stay.map((f) => f["@type"])).toContain("FAQPage");
  await page.goto("/");
  expect((await facts(page)).map((f) => f["@type"])).toEqual(expect.arrayContaining(["Organization", "WebSite", "ItemList"]));
  await expect(page).toHaveTitle(/Tarkarli homestays/);
  const llms = await request.get("/llms.txt");
  expect(llms.headers()["content-type"]).toContain("text/plain");
  expect(await llms.text()).toContain("/stays/hotel-vedansh");
});

test("TC-E2E-65 a visitor opens a guide from the home page and finds stays under it @mobile", async ({ page }, info) => {
  await page.goto("/");
  await page.getByRole("link", { name: "How to reach Tarkarli" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "How to reach Tarkarli" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Places to stay in Tarkarli" })).toBeVisible();
  expect(await fits(page)).toBe(true);
  await page.screenshot({ path: info.outputPath("guide.png"), fullPage: true });
  expect((await page.request.get("/guides/not-a-guide")).status()).toBe(404);
});

test("TC-E2E-66 a travel agent finds rooms and asks for the rate card @mobile", async ({ page }, info) => {
  await page.goto("/");
  await page.getByRole("link", { name: "For travel agents" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Rooms in Tarkarli for your guests");
  await expect(page.getByRole("link", { name: "Check live availability" })).toHaveAttribute("href", "/book");
  expect(await fits(page)).toBe(true);
  await page.screenshot({ path: info.outputPath("agents.png"), fullPage: true });
});

test("TC-E2E-67 staff see their Partner's activity, and other people do not @mobile", async ({ page, context }, info) => {
  const slug = `activity-${info.project.name}-${Date.now()}`;
  await withDb(async (sql) => {
    const [p] = await sql`insert into partners (slug, name, partner_type, status) values (${slug}, 'Activity Homestay', 'stay', 'active') returning id`;
    await sql`insert into partner_memberships (partner_id, user_id, role) values (${p.id}, '00000000-0000-4000-8000-0000000000a3', 'staff')`;
    for (let d = 0; d < 20; d++) for (let i = 0; i <= d % 5; i++) {
      await sql`insert into usage_events (partner_id, meter, channel, src, occurred_at, dedupe_key) values (${p.id}, 'listing_view', 'page', 'detail', now() - make_interval(days => ${d}), ${`${slug}-v-${d}-${i}`})`;
    }
    await sql`insert into usage_events (partner_id, meter, channel, src, dedupe_key) values (${p.id}, 'enquiry_click', 'whatsapp', 'detail', ${`${slug}-t`})`;
  });
  try {
    await signInAs(context, "guest");
    await page.goto("/console");
    await page.getByTestId(`console-partner-${slug}`).getByRole("link", { name: "Activity" }).click();
    const tile = (name: string) => page.locator("dl > div").filter({ hasText: name }).locator("dd").first();
    await expect(tile("Page views")).toHaveText("60");
    await expect(tile("WhatsApp taps")).toHaveText("1");
    expect(await fits(page)).toBe(true);
    await page.screenshot({ path: info.outputPath("activity.png"), fullPage: true });
    await page.getByRole("link", { name: "90 days" }).click();
    await expect(page.getByRole("link", { name: "90 days" })).toHaveAttribute("aria-current", "page");
    expect(await fits(page)).toBe(true);
    await page.goto("/console/hotel-vedansh/activity");
    await expect(page).toHaveURL(/\/account\?denied=1/);
  } finally {
    await withDb((sql) => sql`delete from partners where slug = ${slug}`);
  }
});
