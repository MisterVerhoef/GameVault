import { defineConfig } from "@playwright/test";

// Playwright smoke test configuration.
// The app is built and started via the webServer below; no separate
// dev-server step is needed. Runs against the checked-in catalogue in
// public/catalog/, so no IGDB credentials are required.
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "npm run start",
      url: "http://localhost:3000",
      reuseExistingServer: true,
      timeout: 120_000,
      env: {
        ...process.env,
        IGDB_MOCK: "1",
        GAMEVAULT_E2E_XBOX_DEALS: "1",
        GAMEVAULT_E2E_PLAYSTATION_DEALS: "1",
        GAMEVAULT_E2E_PLAY_ANYWHERE: "1",
      },
    },
    {
      // Second instance with the "unavailable" PlayStation fixture variant, used by
      // e2e/playstation-deals.spec.mjs for the unavailable-fallback test. /deals is
      // ISR, so the fixture variant is selected via env at request time, not the URL.
      command: "npm run start",
      url: "http://localhost:3001",
      reuseExistingServer: true,
      timeout: 120_000,
      env: {
        ...process.env,
        PORT: "3001",
        IGDB_MOCK: "1",
        GAMEVAULT_E2E_XBOX_DEALS: "1",
        GAMEVAULT_E2E_PLAYSTATION_DEALS: "unavailable",
        GAMEVAULT_E2E_PLAY_ANYWHERE: "1",
      },
    },
  ],
  projects: [
    {
      name: "chromium",
      use: { browserName: "chromium" },
    },
  ],
});
