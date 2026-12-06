"use server";
// =============================================================================
// MODULE 1 / FEATURE 2 - Maintain the operation and SMV library (write side).
// Rules enforced here (and again by DB constraints):
//   * only Industrial Engineers          -> requirePermission("smv.write")
//   * SMV > 0                            -> Zod + CHECK smv_positive
//   * an SMV is NEVER overwritten        -> a change inserts a NEW version row
//   * effective dates may not conflict   -> new date must be after the current one
//                                           + EXCLUDE constraint smv_no_overlap
//   * every change audited with old/new SMV
//   * "deactivate" hides an operation from NEW bulletins only; history stays.
// =============================================================================
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { AppError, toFailure, type ActionResult } from "@/lib/errors";
import { parseDay, toISODay } from "@/lib/dates";
import { newOperationSchema, newVersionSchema, operationMetaSchema } from "./schema";

const refresh = (id?: string) => { revalidatePath("/operations"); if (id) revalidatePath(`/operations?op=${id}`); };

/** Friendly message for the two unique fields (code, name). */
function uniqueMessage(e: unknown): { ok: false; error: string; fieldErrors?: Record<string, string> } | null {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
    const target = String((e.meta as { target?: string[] })?.target ?? "");
    const field = target.includes("name") ? "name" : "code";
    return { ok: false, error: `That operation ${field} already exists.`, fieldErrors: { [field]: `Operation ${field} must be unique` } };
  }
  return null;
}

export async function createOperationAction(raw: unknown): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await requirePermission("smv.write");
    const v = newOperationSchema.parse(raw);
    const id = await prisma.$transaction(async (tx) => {
      const op = await tx.operation.create({
        data: { code: v.code, name: v.name, category: v.category, machineType: v.machineType, garmentCategory: v.garmentCategory, description: v.description || null },
      });
      await tx.operationSmvVersion.create({
        data: { operationId: op.id, version: 1, smv: v.smv, effectiveFrom: parseDay(v.effectiveFrom)!, note: "First issue", createdById: user.id, createdByName: user.name },
      });
      await writeAudit(tx, user, { action: "operation.create", entity: "Operation", entityId: op.id, after: { code: v.code, name: v.name, smv: v.smv, effectiveFrom: v.effectiveFrom } });
      return op.id;
    });
    refresh(id);
    return { ok: true, data: { id }, message: "Operation added to the library" };
  } catch (e) {
    return uniqueMessage(e) ?? toFailure(e);
  }
}

export async function addSmvVersionAction(raw: unknown): Promise<ActionResult> {
  try {
    const user = await requirePermission("smv.write");
    const v = newVersionSchema.parse(raw);
    const from = parseDay(v.effectiveFrom)!;
    await prisma.$transaction(async (tx) => {
      // Lock the operation row so two engineers cannot both create "version N+1" at once.
      await tx.$queryRaw`SELECT id FROM "Operation" WHERE id = ${v.operationId} FOR UPDATE`;
      const op = await tx.operation.findUnique({ where: { id: v.operationId } });
      if (!op) throw new AppError("Operation not found.", "NOT_FOUND");
      const current = await tx.operationSmvVersion.findFirst({ where: { operationId: op.id, effectiveTo: null }, orderBy: { version: "desc" } });
      if (!current) throw new AppError("This operation has no current SMV version.", "CONFLICT");
      if (from <= current.effectiveFrom) {
        throw new AppError(`Effective date must be after the current version (${toISODay(current.effectiveFrom)}).`, "VALIDATION",
          { effectiveFrom: `Must be after ${toISODay(current.effectiveFrom)}, when v${current.version} took effect` });
      }
      if (Number(current.smv) === v.smv) throw new AppError("That SMV is the same as the current version.", "VALIDATION", { smv: "Enter a different SMV" });
      // close the open version the day the new one starts (end date is exclusive), then add the new one
      await tx.operationSmvVersion.update({ where: { id: current.id }, data: { effectiveTo: from } });
      const created = await tx.operationSmvVersion.create({
        data: { operationId: op.id, version: current.version + 1, smv: v.smv, effectiveFrom: from, note: v.note || null, createdById: user.id, createdByName: user.name },
      });
      await writeAudit(tx, user, {
        action: "smv.version.create", entity: "Operation", entityId: op.id, reason: v.note || undefined,
        before: { version: current.version, smv: Number(current.smv) }, after: { version: created.version, smv: v.smv, effectiveFrom: v.effectiveFrom },
      });
    });
    refresh(v.operationId);
    return { ok: true, data: undefined, message: "New SMV version issued" };
  } catch (e) {
    return toFailure(e);
  }
}

export async function updateOperationAction(raw: unknown): Promise<ActionResult> {
  try {
    const user = await requirePermission("smv.write");
    const v = operationMetaSchema.parse(raw);
    await prisma.$transaction(async (tx) => {
      const before = await tx.operation.findUnique({ where: { id: v.id } });
      if (!before) throw new AppError("Operation not found.", "NOT_FOUND");
      await tx.operation.update({ where: { id: v.id }, data: { name: v.name, category: v.category, machineType: v.machineType, garmentCategory: v.garmentCategory, description: v.description || null } });
      await writeAudit(tx, user, {
        action: "operation.update", entity: "Operation", entityId: v.id,
        before: { name: before.name, category: before.category, machineType: before.machineType, garmentCategory: before.garmentCategory },
        after: { name: v.name, category: v.category, machineType: v.machineType, garmentCategory: v.garmentCategory },
      });
    });
    refresh(v.id);
    return { ok: true, data: undefined, message: "Operation updated" };
  } catch (e) {
    return uniqueMessage(e) ?? toFailure(e);
  }
}

export async function setOperationActiveAction(id: string, active: boolean): Promise<ActionResult> {
  try {
    const user = await requirePermission("smv.write");
    await prisma.$transaction(async (tx) => {
      const op = await tx.operation.findUnique({ where: { id } });
      if (!op) throw new AppError("Operation not found.", "NOT_FOUND");
      await tx.operation.update({ where: { id }, data: { active } });
      await writeAudit(tx, user, { action: active ? "operation.activate" : "operation.deactivate", entity: "Operation", entityId: id, before: { active: op.active }, after: { active } });
    });
    refresh(id);
    return { ok: true, data: undefined, message: active ? "Operation reactivated" : "Operation deactivated. Hidden from new bulletins" };
  } catch (e) {
    return toFailure(e);
  }
}
