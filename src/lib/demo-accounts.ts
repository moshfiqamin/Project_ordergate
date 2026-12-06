// Demo accounts for local development. The seed script (prisma/seed.ts) creates exactly
// these users, and the login screen offers them as one-click shortcuts.
// NOT for production: change or delete these accounts before any real deployment.
import type { Role } from "@prisma/client";

export const DEMO_PASSWORD = "ordergate123";

export const DEMO_ACCOUNTS: { email: string; name: string; role: Role; label: string }[] = [
  { email: "somanur@ordergate.test", name: "Somanur Rahman", role: "MERCHANDISER", label: "Merchandiser" },
  { email: "jubair@ordergate.test", name: "Jubair Hossain", role: "INDUSTRIAL_ENGINEER", label: "Industrial Engineer" },
  { email: "moshfiq@ordergate.test", name: "Moshfiqul Amin", role: "PRODUCTION_PLANNER", label: "Production Planner" },
  { email: "mehjabin@ordergate.test", name: "Mehjabin Tabassum", role: "COMMERCIAL_MANAGER", label: "Commercial Manager" },
  { email: "admin@ordergate.test", name: "Factory Admin", role: "ADMIN", label: "Administrator" },
];
