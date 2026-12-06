"use server";
// =============================================================================
// COMMON WORKFLOW 2 - Admin role and access management (server actions).
// Only ADMIN (permission "admin.users"). An admin cannot deactivate or demote themselves,
// so the factory can never be locked out of its own admin account.
// =============================================================================
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { Prisma, type Role } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { AppError, toFailure, type ActionResult } from "@/lib/errors";

const ROLES = ["ADMIN", "MERCHANDISER", "INDUSTRIAL_ENGINEER", "PRODUCTION_PLANNER", "COMMERCIAL_MANAGER"] as const;
const createSchema = z.object({
  name: z.string().trim().min(2, "Enter the full name").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  role: z.enum(ROLES),
  password: z.string().min(8, "At least 8 characters").max(100),
});

export async function createUserAction(raw: unknown): Promise<ActionResult> {
  try {
    const admin = await requirePermission("admin.users");
    const v = createSchema.parse(raw);
    await prisma.$transaction(async (tx) => {
      const u = await tx.user.create({ data: { name: v.name, email: v.email, role: v.role as Role, passwordHash: await bcrypt.hash(v.password, 10) } });
      await writeAudit(tx, admin, { action: "user.create", entity: "User", entityId: u.id, after: { email: v.email, role: v.role } });
    });
    revalidatePath("/admin/users");
    return { ok: true, data: undefined, message: "User created" };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { ok: false, error: "That email already has an account.", fieldErrors: { email: "Already registered" } };
    return toFailure(e);
  }
}

export async function updateUserAction(id: string, patch: { role?: Role; active?: boolean }): Promise<ActionResult> {
  try {
    const admin = await requirePermission("admin.users");
    if (id === admin.id && (patch.active === false || (patch.role && patch.role !== "ADMIN"))) throw new AppError("You cannot deactivate or demote your own account.", "CONFLICT");
    if (patch.role && !ROLES.includes(patch.role)) throw new AppError("Unknown role.");
    await prisma.$transaction(async (tx) => {
      const before = await tx.user.findUnique({ where: { id } });
      if (!before) throw new AppError("User not found.", "NOT_FOUND");
      await tx.user.update({ where: { id }, data: patch });
      await writeAudit(tx, admin, { action: patch.active !== undefined ? (patch.active ? "user.activate" : "user.deactivate") : "user.role", entity: "User", entityId: id, before: { role: before.role, active: before.active }, after: { role: patch.role ?? before.role, active: patch.active ?? before.active } });
    });
    revalidatePath("/admin/users");
    return { ok: true, data: undefined, message: "User updated" };
  } catch (e) {
    return toFailure(e);
  }
}
