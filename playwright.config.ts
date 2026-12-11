import { defineConfig, devices } from "@playwright/test";
import { E2E_BASE_URL } from "./e2e/fixtures.mjs";

/**
 * Browser journeys. Two suites over the same tests:
 *  - sanity:     tests tagged @sanity (`npm run e2e:sanity`), a required PR check
 *  - regression: every test (`npm run e2e`)
 * The app runs on a fresh throwaway database (e2e/serve.mjs). See docs/testing.md.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1, // one shared database; tests use their own dates so they never collide
  forbidOnly: !!process.env.CI,
  retries: 0, // a retry would rebook the same date window and fail somewhere misleading; fix flakes instead
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL: E2E_BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    timezoneId: "Asia/Kolkata",
    locale: "en-IN",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] }, grep: /@mobile/ },
  ],
  webServer: {
    command: "node e2e/serve.mjs",
    url: `${E2E_BASE_URL}/api/availability/calendar?from=2030-01-01&to=2030-01-02`,
    timeout: 400_000,
    reuseExistingServer: !process.env.CI && process.env.E2E_REUSE === "1",
    stdout: "pipe",
    stderr: "pipe",
  },
});
