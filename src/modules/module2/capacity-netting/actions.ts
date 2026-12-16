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
import { reserveInTx } from "./reserve";
import { closeQuotations } from "@/modules/module3/quotation/close";

const refresh = (id: string) => { ["/capacity", "/feasibility", "/holds", "/", `/enquiries/${id}`, `/enquiries/${id}/feasibility`].forEach((p) => revalidatePath(p)); };

export async function reserveCapacityAction(enquiryId: string, mode: "HELD" | "COMMITTED"): Promise<ActionResult<{ minutes: number }>> {
  try {
    const user = await requirePermission("capacity.allocate");
    const out = await prisma.$transaction(async (tx) => {
      const r = await reserveInTx(tx, enquiryId, mode, user.name);
      if (mode === "COMMITTED") await closeQuotations(tx, enquiryId, "CONFIRMED");
      await writeAudit(tx, user, { action: mode === "HELD" ? "capacity.hold" : "capacity.commit", entity: "Enquiry", entityId: enquiryId, after: { minutes: r.total, cells: r.cells, expiresAt: r.expiresAt?.toISOString() ?? null } });
      return r.total;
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
      await closeQuotations(tx, enquiryId, "CONFIRMED");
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
      await closeQuotations(tx, enquiryId, outcome === "LOST" ? "LOST" : "WITHDRAWN");
      await writeAudit(tx, user, { action: "capacity.release", entity: "Enquiry", entityId: enquiryId, after: { outcome, rows: n.count } });
    });
    refresh(enquiryId);
    return { ok: true, data: undefined, message: "Capacity returned to the free pool" };
  } catch (e) {
    return toFailure(e);
  }
}
