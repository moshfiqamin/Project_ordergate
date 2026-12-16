// Sidebar menu definition. `roles` only controls what is SHOWN; the server still enforces
// access on every page and action (lib/rbac.ts).
import type { Role } from "@prisma/client";

export type NavEntry = { href: string; label: string; icon: string; roles?: Role[]; module: string };
export type NavGroup = { title: string; items: NavEntry[] };

const STAFF: Role[] = ["MERCHANDISER", "COMMERCIAL_MANAGER", "PRODUCTION_PLANNER", "INDUSTRIAL_ENGINEER"];

export const NAV: NavGroup[] = [
  { title: "Overview", items: [{ href: "/", label: "Dashboard", icon: "House", module: "common" }] },
  {
    title: "Enquiry and style",
    items: [
      { href: "/enquiries", label: "Enquiries", icon: "Envelope", module: "m1" },
      { href: "/operations", label: "Operation library", icon: "Gear", module: "m1" },
    ],
  },
  {
    title: "Capacity",
    items: [
      { href: "/lines", label: "Production lines", icon: "Factory", module: "m2" },
      { href: "/calendar", label: "Capacity calendar", icon: "CalendarBlank", module: "m2" },
      { href: "/capacity", label: "Free capacity", icon: "ChartBar", module: "m2" },
      { href: "/feasibility", label: "Feasibility check", icon: "Path", module: "m2" },
    ],
  },
  {
    title: "Costing",
    items: [{ href: "/rate-cards", label: "Cost rate cards", icon: "Receipt", roles: ["MERCHANDISER", "COMMERCIAL_MANAGER", "PRODUCTION_PLANNER", "INDUSTRIAL_ENGINEER"], module: "m3" }],
  },
  {
    title: "Quotation and commitment",
    items: [
      { href: "/holds", label: "Capacity holds", icon: "Hourglass", roles: STAFF, module: "m3" },
      { href: "/variance", label: "Variance review", icon: "ChartLineUp", roles: STAFF, module: "m3" },
    ],
  },
  {
    title: "Reports and alerts",
    items: [
      { href: "/reports", label: "Decision reports", icon: "FileText", roles: STAFF, module: "m3" },
      { href: "/alerts", label: "Alerts", icon: "Bell", roles: STAFF, module: "m3" },
    ],
  },
  {
    title: "Administration",
    items: [
      { href: "/admin/users", label: "Users and roles", icon: "UsersThree", roles: ["ADMIN"], module: "common" },
      { href: "/admin/audit", label: "Audit trail", icon: "ListChecks", roles: ["ADMIN", "COMMERCIAL_MANAGER", "PRODUCTION_PLANNER", "INDUSTRIAL_ENGINEER"], module: "common" },
    ],
  },
];
