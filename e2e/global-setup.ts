// Reset the database to the demo data before the suite runs (the seed wipes and reloads everything).
import { execSync } from "node:child_process";

export default async function globalSetup() {
  execSync("npm run db:seed", { stdio: "ignore" });
}
