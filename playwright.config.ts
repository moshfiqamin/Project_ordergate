// Playwright end-to-end tests. They drive the REAL app in the installed Google Chrome (channel "chrome"),
// so no browser download is needed. globalSetup re-seeds the database so every run starts identical.
import { defineConfig } from "@playwright/test";

// E2E_PORT lets the suite run against a second server + second database, so it never wipes your demo data.
const port = process.env.E2E_PORT ?? "3000";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  workers: 1, // tests share one database, so they run one after another
  fullyParallel: false,
  reporter: [["list"]],
  globalSetup: "./e2e/global-setup.ts",
  use: { baseURL: `http://localhost:${port}`, channel: "chrome", headless: true, screenshot: "only-on-failure" },
  webServer: { command: "npm run dev", url: `http://localhost:${port}/login`, reuseExistingServer: true, timeout: 120_000 },
});
