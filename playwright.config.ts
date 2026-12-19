import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests. They need a running app connected to a TEST database that
 * has been migrated and seeded with `npm run db:seed -- --demo`.
 *
 *   E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD  – the seeded super admin (defaults to SEED_ADMIN_*)
 *   E2E_BASE_URL                          – use an already-running site (otherwise the API and the site are launched)
 *   CHROME_PATH                           – use an installed Chrome (needed on macOS 12, where Playwright can't download browsers)
 *
 * Never point these tests at production: they create staff accounts, requests and quotations.
 */
const port = 3123;
// The site forwards /api routes to http://127.0.0.1:4000. That address is fixed when the site is built
// (next.config.ts), so the test API uses the same port.
const apiPort = 4000;
const apiURL = `http://127.0.0.1:${apiPort}`;
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${port}`;
const launchOptions = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {};

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  timeout: 60_000,
  use: { baseURL, trace: "retain-on-failure", screenshot: "only-on-failure", launchOptions },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], launchOptions } },
    { name: "mobile", use: { ...devices["Pixel 7"], launchOptions }, testMatch: /public\.spec\.ts|quote-request\.spec\.ts/ }
  ],
  // The site no longer has its own /api routes for health, catalogue, photos and downloads: it forwards them to the
  // Fastify API. So both are started: the API first (run `npm run api:build` before), then the site pointed at it.
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : [
        {
          command: "npm run start --prefix backend",
          url: `${apiURL}/api/health`,
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
          env: { NODE_ENV: "production", PORT: String(apiPort), DOCS_ENABLED: "true", LOG_LEVEL: "warn" }
        },
        {
          command: `npm run start -- -p ${port}`,
          url: `${baseURL}/api/health`,
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
          env: { AUTH_TRUST_HOST: "true", NEXT_PUBLIC_SITE_URL: baseURL }
        }
      ]
});
