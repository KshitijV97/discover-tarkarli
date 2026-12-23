import { expect, test, type Page } from "@playwright/test";
import { isoDaysFromToday, withDb } from "./support";

/** Marathi and Hindi for guests. The browser's language comes from `locale`. */

async function switchTo(page: Page, name: string) {
  const menu = page.getByRole("button", { name: /^(Menu|मेनू)$/ });
  if (await menu.isVisible()) await menu.click();
  await page.getByLabel("Language / भाषा").filter({ visible: true }).selectOption({ label: name });
}
const lang = (page: Page) => expect(page.locator("html"));

test.describe("a phone set to Marathi", () => {
  test.use({ locale: "mr-IN" });
  test("TC-E2E-58 the site opens in Marathi, English is one tap away, and the choice is kept @sanity @mobile", async ({ page }) => {
    await page.goto("/");
    await lang(page).toHaveAttribute("lang", "mr-IN");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("कोकण किनाऱ्यावर राहा, खा आणि फिरा");
    await switchTo(page, "English");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Stay, eat and explore on the Konkan coast");
    await page.goto("/food");
    await lang(page).toHaveAttribute("lang", "en-IN");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Konkan dishes, cooked to order");
  });
});

test.describe("a phone set to Hindi", () => {
  test.use({ locale: "hi-IN" });
  test("TC-E2E-59 a guest books and changes meals in Hindi, and switching keeps the booking being filled in @sanity @mobile", async ({ page }) => {
    await page.goto(`/book?checkIn=${isoDaysFromToday(140)}&checkOut=${isoDaysFromToday(142)}`);
    await page.getByRole("button", { name: "कमरा चुनें" }).first().click();
    await page.getByRole("button", { name: "आगे बढ़ें" }).filter({ visible: true }).first().click();
    await page.getByLabel("पूरा नाम").fill("Asha Hindi");
    await switchTo(page, "मराठी");
    await expect(page.getByLabel("पूर्ण नाव")).toHaveValue("Asha Hindi");
    await switchTo(page, "हिन्दी");
    await page.getByLabel("मोबाइल (WhatsApp)").fill("9876501234");
    await page.getByLabel("ईमेल").fill("hindi@e2e.test");
    await page.getByRole("button", { name: "बुकिंग पक्की करें" }).filter({ visible: true }).first().click();
    await expect(page).toHaveURL(/\/booking\//);
    await expect(page.getByText("धन्यवाद, Asha!")).toBeVisible();
    await page.getByRole("button", { name: "सबके लिए हर रात का खाना" }).click();
    await page.getByRole("button", { name: "भोजन सेव करें" }).click();
    await expect(page.getByText("भोजन बदल दिया गया।")).toBeVisible();
    const [b] = await withDb((sql) => sql`select count(*)::int as n from bookings where guest_email = 'hindi@e2e.test'`);
    expect(b.n).toBeGreaterThan(0);
  });
});

test("TC-E2E-60 English stays the default for any other language", async ({ page, browser }) => {
  await page.goto("/");
  await lang(page).toHaveAttribute("lang", "en-IN");
  const french = await browser.newContext({ locale: "fr-FR" });
  const p = await french.newPage();
  await p.goto(new URL("/", page.url()).href);
  await lang(p).toHaveAttribute("lang", "en-IN");
  await french.close();
});
