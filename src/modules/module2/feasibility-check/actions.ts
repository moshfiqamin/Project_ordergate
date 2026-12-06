"use server";
// MODULE 2 / FEATURE 4 - store a feasibility check so the verdict can be traced later.
// The server re-runs the check itself; the browser never supplies the result.
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { AppError, toFailure, type ActionResult } from "@/lib/errors";
import { parseDay, today } from "@/lib/dates";
import { runFeasibility } from "./service";

export async function recordFeasibilityRunAction(enquiryId: string): Promise<ActionResult> {
  try {
    const user = await requirePermission("feasibility.run");
    await prisma.$transaction(async (tx) => {
      const r = await runFeasibility(tx, enquiryId);
      if (!r) throw new AppError("Enquiry not found.", "NOT_FOUND");
      if (!r.result || !r.input) throw new AppError("Build the operation bulletin first.", "VALIDATION");
      const run = await tx.feasibilityRun.create({
        data: {
          enquiryId, runOn: today(), shipmentDate: parseDay(r.enquiry.shipmentDate)!, feasible: r.result.feasible, constraint: r.result.constraint,
          latestStartDate: r.result.latestStart ? parseDay(r.result.latestStart) : null, requiredMinutes: r.input.requiredMinutes, availableMinutes: r.result.windowFreeMinutes,
          detail: { headline: r.result.headline, timeline: r.result.timeline, supplierLeadDays: r.input.supplierLeadDays, lines: r.eligibleLines.map((l) => l.code) },
          createdByName: user.name,
        },
      });
      await writeAudit(tx, user, { action: "feasibility.record", entity: "Enquiry", entityId: enquiryId, after: { runId: run.id, feasible: r.result.feasible, constraint: r.result.constraint } });
    });
    revalidatePath(`/enquiries/${enquiryId}/feasibility`);
    revalidatePath("/feasibility");
    return { ok: true, data: undefined, message: "Check recorded" };
  } catch (e) {
    return toFailure(e);
  }
}
