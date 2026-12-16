// =============================================================================
// Role-based access control (Common workflow #2).
// IMPORTANT: this is the REAL security check. Middleware only redirects anonymous
// visitors for convenience; every Server Action and page calls requireUser/can() so
// access is enforced on the server, not only hidden in the interface.
// =============================================================================
import { cache } from "react";
import type { Role } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/errors";

/** Which roles may perform which operation. Add a row here to add a permission. */
export const PERMISSIONS = {
  // Module 1
  "enquiry.write": ["MERCHANDISER"],
  "smv.write": ["INDUSTRIAL_ENGINEER"], // spec: ONLY industrial engineers change the library
  "bulletin.write": ["INDUSTRIAL_ENGINEER"],
  "consumption.write": ["MERCHANDISER"],
  // Module 2
  "line.write": ["PRODUCTION_PLANNER"],
  "calendar.write": ["PRODUCTION_PLANNER"],
  "capacity.allocate": ["PRODUCTION_PLANNER"],
  "feasibility.run": ["MERCHANDISER", "PRODUCTION_PLANNER", "COMMERCIAL_MANAGER", "INDUSTRIAL_ENGINEER"],
  // Module 3
  "ratecard.write": ["COMMERCIAL_MANAGER"], // spec: commercial managers maintain rate cards and margin policy
  "ratecard.read": ["MERCHANDISER", "COMMERCIAL_MANAGER", "PRODUCTION_PLANNER", "INDUSTRIAL_ENGINEER"],
  "pricefloor.run": ["MERCHANDISER", "COMMERCIAL_MANAGER"],
  "pricefloor.read": ["MERCHANDISER", "COMMERCIAL_MANAGER", "PRODUCTION_PLANNER", "INDUSTRIAL_ENGINEER"],
  "verdict.run": ["MERCHANDISER", "COMMERCIAL_MANAGER"],
  "override.write": ["COMMERCIAL_MANAGER"],
  "quotation.issue": ["MERCHANDISER"],
  "variance.write": ["INDUSTRIAL_ENGINEER"],
  "reports.run": ["MERCHANDISER", "COMMERCIAL_MANAGER", "PRODUCTION_PLANNER", "INDUSTRIAL_ENGINEER"],
  "alerts.settings": ["COMMERCIAL_MANAGER"],
  // Common
  "admin.users": ["ADMIN"],
  "audit.read": ["ADMIN", "COMMERCIAL_MANAGER", "PRODUCTION_PLANNER", "INDUSTRIAL_ENGINEER"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function roleCan(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

export type SessionUser = { id: string; name: string; email: string; role: Role };

/**
 * Returns the signed-in user, RE-LOADED from the database. A JWT stays valid until it
 * expires, so we re-check `active` here: a deactivated user loses access immediately.
 */
export const requireUser = cache(async (): Promise<SessionUser> => {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) throw new AppError("Please sign in.", "UNAUTHENTICATED");
  const u = await prisma.user.findUnique({ where: { id } });
  if (!u || !u.active) throw new AppError("This account is no longer active.", "UNAUTHENTICATED");
  return { id: u.id, name: u.name, email: u.email, role: u.role };
});

/** requireUser + permission check. Throws FORBIDDEN when the role is not allowed. */
export async function requirePermission(permission: Permission): Promise<SessionUser> {
  const user = await requireUser();
  if (!roleCan(user.role, permission)) {
    throw new AppError("Your role is not permitted to do this.", "FORBIDDEN");
  }
  return user;
}

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Administrator",
  MERCHANDISER: "Merchandiser",
  INDUSTRIAL_ENGINEER: "Industrial Engineer",
  PRODUCTION_PLANNER: "Production Planner",
  COMMERCIAL_MANAGER: "Commercial Manager",
};
