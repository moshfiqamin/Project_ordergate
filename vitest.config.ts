import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import path from "node:path";
export default defineConfig({
  // the database tests read DATABASE_URL from .env
  test: { environment: "node", include: ["src/**/*.test.ts"], env: loadEnv("", process.cwd(), "") },
  // "server-only" throws outside Next.js, so tests alias it to an empty stub
  resolve: { alias: { "@": path.resolve(__dirname, "src"), "server-only": path.resolve(__dirname, "src/test/server-only-stub.ts") } },
});
