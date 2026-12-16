// Reset the TEST database to the demo data before the suite runs (the seed wipes and reloads everything).
import { execSync } from "node:child_process";

export default async function globalSetup() {
  if (!process.env.DATABASE_URL?.includes("e2e")) throw new Error("Refusing to reset a database that is not a test (e2e) database.");
  execSync("npx prisma migrate deploy && npm run db:seed", { stdio: "ignore" });
}
