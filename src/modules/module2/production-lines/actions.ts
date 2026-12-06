"use server";
// =============================================================================
// MODULE 2 / FEATURE 1 - Maintain production lines and efficiency profiles (planner).
//   * a new line is created TOGETHER with its first efficiency revision (one transaction),
//     otherwise a line without a revision would silently have 0 capacity
//   * efficiency revisions are append-only and dated -> earlier estimates stay reproducible
//   * a line with future held/committed capacity cannot be deactivated
// =============================================================================
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { AppError, toFailure, type ActionResult } from "@/lib/errors";
import { parseDay, today, weekStartSat } from "@/lib/dates";
import { addEfficiencySchema, createLineSchema, updateLineSchema } from "./schema";

const refresh = () => { revalidatePath("/lines"); revalidatePath("/capacity"); revalidatePath("/calendar"); };

export async function createLineAction(raw: unknown): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await requirePermission("line.write");
    const v = createLineSchema.parse(raw);
    const id = await prisma.$transaction(async (tx) => {
      const line = await tx.productionLine.create({
        data: { code: v.code, name: v.name, operatorCount: v.operatorCount, hoursPerDay: v.hoursPerDay, categories: v.categories, floorNote: v.floorNote || null, imageUrl: "/img/line-wide.jpg" },
      });
      await tx.efficiencyRevision.create({ data: { lineId: line.id, efficiencyPct: v.efficiencyPct, effectiveFrom: parseDay(v.effectiveFrom)!, reason: v.reason || "Initial efficiency profile", createdByName: user.name } });
      await writeAudit(tx, user, { action: "line.create", entity: "ProductionLine", entityId: line.id, after: { code: v.code, operators: v.operatorCount, hours: v.hoursPerDay, efficiency: v.efficiencyPct } });
      return line.id;
    });
    refresh();
    return { ok: true, data: { id }, message: "Production line created" };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { ok: false, error: "That line code already exists.", fieldErrors: { code: "Line code must be unique" } };
    return toFailure(e);
  }
}

export async function updateLineAction(raw: unknown): Promise<ActionResult> {
  try {
    const user = await requirePermission("line.write");
    const v = updateLineSchema.parse(raw);
    await prisma.$transaction(async (tx) => {
      const before = await tx.productionLine.findUnique({ where: { id: v.id } });
      if (!before) throw new AppError("Line not found.", "NOT_FOUND");
      if (before.active && !v.active) {
        const future = await tx.capacityAllocation.count({
          where: { lineId: v.id, status: { in: ["HELD", "COMMITTED"] }, weekStart: { gte: weekStartSat(today()) }, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
        });
        if (future > 0) throw new AppError(`Line has ${future} future capacity reservation(s). Release or move them before deactivating.`, "CONFLICT");
      }
      await tx.productionLine.update({ where: { id: v.id }, data: { name: v.name, operatorCount: v.operatorCount, hoursPerDay: v.hoursPerDay, categories: v.categories, floorNote: v.floorNote || null, active: v.active } });
      await writeAudit(tx, user, {
        action: "line.update", entity: "ProductionLine", entityId: v.id,
        before: { name: before.name, operators: before.operatorCount, hours: Number(before.hoursPerDay), categories: before.categories, active: before.active },
        after: { name: v.name, operators: v.operatorCount, hours: v.hoursPerDay, categories: v.categories, active: v.active },
      });
    });
    refresh();
    return { ok: true, data: undefined, message: "Line saved" };
  } catch (e) {
    return toFailure(e);
  }
}

export async function addEfficiencyRevisionAction(raw: unknown): Promise<ActionResult> {
  try {
    const user = await requirePermission("line.write");
    const v = addEfficiencySchema.parse(raw);
    await prisma.$transaction(async (tx) => {
      const line = await tx.productionLine.findUnique({ where: { id: v.lineId }, include: { efficiencyRevisions: { orderBy: { effectiveFrom: "desc" }, take: 1 } } });
      if (!line) throw new AppError("Line not found.", "NOT_FOUND");
      const rev = await tx.efficiencyRevision.create({ data: { lineId: v.lineId, efficiencyPct: v.efficiencyPct, effectiveFrom: parseDay(v.effectiveFrom)!, reason: v.reason || null, createdByName: user.name } });
      await writeAudit(tx, user, {
        action: "line.efficiency.revise", entity: "ProductionLine", entityId: v.lineId, reason: v.reason || undefined,
        before: line.efficiencyRevisions[0] ? { efficiency: Number(line.efficiencyRevisions[0].efficiencyPct) } : undefined, after: { efficiency: v.efficiencyPct, effectiveFrom: v.effectiveFrom, id: rev.id },
      });
    });
    refresh();
    return { ok: true, data: undefined, message: "New efficiency revision saved" };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { ok: false, error: "A revision already exists for that effective date.", fieldErrors: { effectiveFrom: "Pick a date without a revision" } };
    return toFailure(e);
  }
}
