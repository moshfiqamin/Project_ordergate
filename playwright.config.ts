// Playwright end-to-end tests. They drive the REAL app in the installed Google Chrome (channel "chrome"),
// so no browser download is needed. globalSetup re-seeds the database so every run starts identical.
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  workers: 1, // tests share one database, so they run one after another
  fullyParallel: false,
  reporter: [["list"]],
  globalSetup: "./e2e/global-setup.ts",
  use: { baseURL: "http://localhost:3000", channel: "chrome", headless: true, screenshot: "only-on-failure" },
  webServer: { command: "npm run dev", url: "http://localhost:3000/login", reuseExistingServer: true, timeout: 120_000 },
});
