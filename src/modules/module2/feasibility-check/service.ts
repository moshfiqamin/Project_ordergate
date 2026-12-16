import "server-only";
// =============================================================================
// MODULE 2 / FEATURE 4 - one function that loads everything and runs the backward
// schedule for an enquiry. Used by the Feasibility page, the "record check" action and
// the capacity reserve action, so all three always agree.
// =============================================================================
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { today, toISODay, parseDay } from "@/lib/dates";
import { loadPlanningContext } from "@/modules/common/planning-context";
import { getAllocatedMap } from "@/modules/module2/capacity-netting/queries";
import { planAllocation } from "@/modules/module2/capacity-netting/calc";
import { backwardSchedule, type FeasibilityInput } from "./calc";

type Db = Prisma.TransactionClient | typeof prisma;

export async function runFeasibility(db: Db, enquiryId: string, opts: { shipDate?: Date } = {}) {
  const e = await db.enquiry.findUnique({ where: { id: enquiryId }, include: { style: true, bulletin: true, consumption: true } });
  if (!e) return null;
  const shipmentDate = opts.shipDate ?? e.shipmentDate;
  const plan = await loadPlanningContext();
  const lines = plan.lines.filter((l) => l.active && l.categories.includes(e.style.category));
  const allocated = await getAllocatedMap(db, { excludeEnquiryId: e.id });
  const meta = {
    enquiry: { id: e.id, reference: e.reference, buyerName: e.buyerName, quantity: e.quantity, status: e.status, shipmentDate: toISODay(shipmentDate), style: { code: e.style.code, name: e.style.name, category: e.style.category } },
    hasBulletin: !!e.bulletin, hasConsumption: !!e.consumption,
    eligibleLines: lines.map((l) => ({ id: l.id, code: l.code, name: l.name })),
  };
  if (!e.bulletin) return { ...meta, input: null, result: null, cells: [], blocked: "NO_BULLETIN" as const };

  const input: FeasibilityInput = {
    today: today(), shipmentDate,
    requiredMinutes: Math.ceil(Number(e.bulletin.totalMinutes)), // round UP the need so we never under-reserve
    supplierLeadDays: e.consumption?.supplierLeadDays ?? 0, lead: plan.lead, lines, ctx: plan.ctx, allocated,
  };
  const result = backwardSchedule(input);
  const cells = result.feasible && result.sewEnd && result.earliestSewStart ? planAllocation(input, result.sewEnd, result.earliestSewStart) : [];
  return { ...meta, input, result, cells, blocked: null, holdValidityDays: plan.holdValidityDays, shipDate: parseDay(meta.enquiry.shipmentDate)! };
}
