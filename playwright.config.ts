// Playwright end-to-end tests in the installed Google Chrome. They use their OWN database (ordergate_e2e),
// port and build folder, so running them never wipes the demo data or disturbs a running demo server.
import { readFileSync } from "node:fs";
import { defineConfig } from "@playwright/test";

const port = process.env.E2E_PORT ?? "3100";
const demoUrl = readFileSync(".env", "utf8").match(/^DATABASE_URL="?([^"\n]+)/m)?.[1] ?? "";
process.env.DATABASE_URL = process.env.E2E_DATABASE_URL ?? demoUrl.replace(/\/[^/?]+(\?|$)/, "/ordergate_e2e$1");

export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  workers: 1, // tests share one database, so they run one after another
  fullyParallel: false,
  reporter: [["list"]],
  globalSetup: "./e2e/global-setup.ts",
  use: { baseURL: `http://localhost:${port}`, channel: "chrome", headless: true, screenshot: "only-on-failure" },
  webServer: {
    command: `npx next dev -p ${port}`, url: `http://localhost:${port}/login`, reuseExistingServer: false, timeout: 180_000,
    // blank Google keys: tests never send mail or write to a real sheet
    env: { DATABASE_URL: process.env.DATABASE_URL, NEXT_DIST_DIR: ".next-e2e", GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "", GOOGLE_REFRESH_TOKEN: "" },
  },
});
