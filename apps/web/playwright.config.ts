import { randomBytes } from "node:crypto";
import { defineConfig } from "@playwright/test";

/**
 * Browser test of the whole journey (docs/demo.md), on the built apps and the TEST database.
 * Own ports, so it can run beside the dev servers. Run `npm run build` first, then `npm run test:browser`.
 */
const API = "http://localhost:4100";
const WEB = "http://localhost:3100";

// New random passwords for each run, set before the API server and the test start. Never written down.
process.env.SEED_ADMIN_PASSWORD = process.env.BROWSER_TEST_ADMIN_PASSWORD ??= randomBytes(18).toString("base64url");
process.env.SEED_KITCHEN_PASSWORD = process.env.BROWSER_TEST_KITCHEN_PASSWORD ??= randomBytes(18).toString("base64url");
process.env.SEED_DRIVER_PASSWORD = process.env.BROWSER_TEST_DRIVER_PASSWORD ??= randomBytes(18).toString("base64url");

export default defineConfig({
  testDir: "./e2e",
  timeout: 180_000,
  expect: { timeout: 10_000 },
  workers: 1, // one shared kitchen
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: {
    baseURL: WEB,
    channel: "chrome", // the Chrome that is already installed, here and on CI: no browser download
    locale: "en-GB",
    actionTimeout: 15_000, // fail at the missing button, not at the end of the test
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "npm run start:browser-test -w @tessma/api",
      cwd: "../..",
      url: `${API}/health`,
      env: { PORT: "4100" },
      timeout: 120_000,
      reuseExistingServer: false,
    },
    {
      command: "npm run start -- --port 3100",
      url: `${WEB}/staff/sign-in`,
      env: { API_URL: API, STOREFRONT_TENANT_SLUG: "tessma-demo", PREVIEW_PASSWORD: "", STRIPE_PUBLISHABLE_KEY: "" }, // no preview password and no Stripe here
      timeout: 60_000,
      reuseExistingServer: false,
    },
  ],
});
