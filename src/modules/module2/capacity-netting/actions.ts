"use server";
// =============================================================================
// MODULE 2 / FEATURE 3 - Reserve, commit and release capacity (production planner).
//
// "Two users cannot independently commit the same capacity":
//   1. inside ONE transaction we take a Postgres ADVISORY LOCK for every line-week in the
//      scheduling window (in sorted order, so two planners can never deadlock);
//   2. only AFTER the locks are held do we re-read what is free and compute the plan;
//   3. the second user waits for the first to finish, then sees the reduced free capacity
//      and either gets a smaller/different plan or a clear "not feasible any more" error.
// =============================================================================
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { AppError, toFailure, type ActionResult } from "@/lib/errors";
import { addDays, parseDay, weekStartSat, toISODay } from "@/lib/dates";
import { runFeasibility } from "@/modules/module2/feasibility-check/service";

const refresh = (id: string) => { ["/capacity", "/feasibility", "/", `/enquiries/${id}`, `/enquiries/${id}/feasibility`].forEach((p) => revalidatePath(p)); };

export async function reserveCapacityAction(enquiryId: string, mode: "HELD" | "COMMITTED"): Promise<ActionResult<{ minutes: number }>> {
  try {
    const user = await requirePermission("capacity.allocate");
    const out = await prisma.$transaction(async (tx) => {
      const pre = await runFeasibility(tx, enquiryId);
      if (!pre) throw new AppError("Enquiry not found.", "NOT_FOUND");
      if (pre.enquiry.status === "CONFIRMED" || pre.enquiry.status === "LOST") throw new AppError(`A ${pre.enquiry.status.toLowerCase()} enquiry cannot reserve capacity.`, "CONFLICT");
      if (!pre.input || !pre.result) throw new AppError("Build the operation bulletin first. Capacity cannot be reserved without required minutes.", "VALIDATION");

      // ---- 1. lock every line-week of the window (sorted => no deadlocks) ----
      const from = parseDay(pre.result.earliestSewStart ?? pre.enquiry.shipmentDate)!;
      const to = parseDay(pre.result.sewEnd ?? pre.enquiry.shipmentDate)!;
      const keys: string[] = [];
      for (const l of pre.eligibleLines) for (let ws = weekStartSat(from); ws <= to; ws = addDays(ws, 7)) keys.push(`${l.id}|${toISODay(ws)}`);
      for (const k of keys.sort()) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${k}))`;

      // ---- 2. re-run on fresh data now that we hold the locks ----
      const fresh = await runFeasibility(tx, enquiryId);
      if (!fresh?.input || !fresh.result) throw new AppError("Enquiry changed. Reload and try again.", "CONFLICT");
      if (!fresh.result.feasible) throw new AppError(`Cannot reserve: ${fresh.result.headline}`, "CONFLICT");
      const total = fresh.cells.reduce((s, c) => s + c.minutes, 0);
      if (total < fresh.input.requiredMinutes - fresh.cells.length) throw new AppError("The free capacity changed while you were reserving. Run the check again.", "CONFLICT");

      // ---- 3. replace this enquiry's own reservation, then write the new one ----
      const settings = await tx.factorySettings.findUnique({ where: { id: 1 } });
      const expiresAt = mode === "HELD" ? addDays(new Date(), settings?.holdValidityDays ?? 7) : null;
      await tx.capacityAllocation.deleteMany({ where: { enquiryId, status: { in: ["HELD", "RELEASED"] } } });
      await tx.capacityAllocation.createMany({ data: fresh.cells.map((c) => ({ enquiryId, lineId: c.lineId, weekStart: parseDay(c.weekStart)!, minutes: c.minutes, status: mode, expiresAt, createdByName: user.name })) });
      await tx.enquiry.update({ where: { id: enquiryId }, data: { status: mode === "HELD" ? "QUOTED" : "CONFIRMED" } });
      await writeAudit(tx, user, { action: mode === "HELD" ? "capacity.hold" : "capacity.commit", entity: "Enquiry", entityId: enquiryId, after: { minutes: total, cells: fresh.cells.length, expiresAt: expiresAt?.toISOString() ?? null } });
      return total;
    }, { timeout: 30_000, maxWait: 15_000 });
    refresh(enquiryId);
    return { ok: true, data: { minutes: out }, message: mode === "HELD" ? `Held ${out.toLocaleString()} minutes` : `Committed ${out.toLocaleString()} minutes` };
  } catch (e) {
    return toFailure(e);
  }
}

/** Convert an unexpired hold into committed capacity (the buyer confirmed). */
export async function commitHoldAction(enquiryId: string): Promise<ActionResult> {
  try {
    const user = await requirePermission("capacity.allocate");
    await prisma.$transaction(async (tx) => {
      const held = await tx.capacityAllocation.findMany({ where: { enquiryId, status: "HELD" } });
      if (held.length === 0) throw new AppError("There is no hold to confirm.", "NOT_FOUND");
      if (held.some((h) => h.expiresAt && h.expiresAt <= new Date())) throw new AppError("The hold has expired and its capacity was released. Reserve again.", "CONFLICT");
      await tx.capacityAllocation.updateMany({ where: { enquiryId, status: "HELD" }, data: { status: "COMMITTED", expiresAt: null } });
      await tx.enquiry.update({ where: { id: enquiryId }, data: { status: "CONFIRMED" } });
      await writeAudit(tx, user, { action: "capacity.commit", entity: "Enquiry", entityId: enquiryId, after: { minutes: held.reduce((s, h) => s + h.minutes, 0) } });
    });
    refresh(enquiryId);
    return { ok: true, data: undefined, message: "Hold converted to committed capacity" };
  } catch (e) {
    return toFailure(e);
  }
}

/** Return an enquiry's held or committed minutes to the free pool. */
export async function releaseCapacityAction(enquiryId: string, outcome: "OPEN" | "LOST"): Promise<ActionResult> {
  try {
    const user = await requirePermission("capacity.allocate");
    await prisma.$transaction(async (tx) => {
      const n = await tx.capacityAllocation.updateMany({ where: { enquiryId, status: { in: ["HELD", "COMMITTED"] } }, data: { status: "RELEASED" } });
      if (n.count === 0) throw new AppError("This enquiry holds no capacity.", "NOT_FOUND");
      await tx.enquiry.update({ where: { id: enquiryId }, data: { status: outcome } });
      await writeAudit(tx, user, { action: "capacity.release", entity: "Enquiry", entityId: enquiryId, after: { outcome, rows: n.count } });
    });
    refresh(enquiryId);
    return { ok: true, data: undefined, message: "Capacity returned to the free pool" };
  } catch (e) {
    return toFailure(e);
  }
}
