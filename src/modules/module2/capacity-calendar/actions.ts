"use server";
// =============================================================================
// MODULE 2 / FEATURE 2 - Maintain the working-day calendar (planner).
//   * exceptions are dated and attributed; "delete" is a soft revoke so history stays
//   * a compensating day must fall on a normal weekly off day (otherwise it does nothing)
//   * the maths in calc.ts reads these rows, so every capacity figure follows the calendar
// =============================================================================
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { AppError, toFailure, type ActionResult } from "@/lib/errors";
import { eachDay, parseDay } from "@/lib/dates";
import { exceptionSchema, settingsSchema } from "./schema";

const refresh = () => { ["/calendar", "/capacity", "/feasibility", "/lines"].forEach((p) => revalidatePath(p)); };

export async function addExceptionAction(raw: unknown): Promise<ActionResult> {
  try {
    const user = await requirePermission("calendar.write");
    const v = exceptionSchema.parse(raw);
    const start = parseDay(v.startDate)!, end = parseDay(v.endDate)!;
    await prisma.$transaction(async (tx) => {
      if (v.type === "COMPENSATING_DAY") {
        const settings = await tx.factorySettings.findUnique({ where: { id: 1 } });
        const off = settings?.weeklyOffDays ?? [5];
        const bad = eachDay(start, end).find((d) => !off.includes(d.getUTCDay()));
        if (bad) throw new AppError("A compensating working day must fall on a normal weekly off day.", "VALIDATION", { startDate: "Choose weekly off days only (for example a Friday)" });
      }
      // one row per line when specific lines are chosen; one factory-wide row otherwise
      const targets: (string | null)[] = v.type === "MAINTENANCE" || v.lineIds.length ? v.lineIds : [null];
      for (const lineId of targets) {
        const row = await tx.calendarException.create({
          data: { type: v.type, startDate: start, endDate: end, lineId, extraHours: v.type === "OVERTIME" ? v.extraHours : null, reason: v.reason, createdByName: user.name },
        });
        await writeAudit(tx, user, { action: "calendar.exception.add", entity: "CalendarException", entityId: row.id, reason: v.reason, after: { type: v.type, from: v.startDate, to: v.endDate, lineId } });
      }
    });
    refresh();
    return { ok: true, data: undefined, message: "Calendar exception saved. Capacity recalculated" };
  } catch (e) {
    return toFailure(e);
  }
}

export async function revokeExceptionAction(id: string): Promise<ActionResult> {
  try {
    const user = await requirePermission("calendar.write");
    await prisma.$transaction(async (tx) => {
      const ex = await tx.calendarException.findUnique({ where: { id } });
      if (!ex || ex.revokedAt) throw new AppError("Exception not found.", "NOT_FOUND");
      await tx.calendarException.update({ where: { id }, data: { revokedAt: new Date(), revokedBy: user.name } });
      await writeAudit(tx, user, { action: "calendar.exception.revoke", entity: "CalendarException", entityId: id, before: { type: ex.type, from: ex.startDate.toISOString().slice(0, 10), to: ex.endDate.toISOString().slice(0, 10) } });
    });
    refresh();
    return { ok: true, data: undefined, message: "Exception revoked" };
  } catch (e) {
    return toFailure(e);
  }
}

export async function updateSettingsAction(raw: unknown): Promise<ActionResult> {
  try {
    const user = await requirePermission("calendar.write");
    const v = settingsSchema.parse(raw);
    await prisma.$transaction(async (tx) => {
      const before = await tx.factorySettings.findUnique({ where: { id: 1 } });
      await tx.factorySettings.upsert({ where: { id: 1 }, create: { id: 1, ...v }, update: v });
      await writeAudit(tx, user, { action: "settings.update", entity: "FactorySettings", entityId: "1", before: before ? { weeklyOff: before.weeklyOffDays, cutting: before.cuttingDays } : undefined, after: { weeklyOff: v.weeklyOffDays, cutting: v.cuttingDays } });
    });
    refresh();
    return { ok: true, data: undefined, message: "Factory settings saved" };
  } catch (e) {
    return toFailure(e);
  }
}
