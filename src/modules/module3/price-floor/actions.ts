"use server";
// =============================================================================
// MODULE 3 / FEATURE 2 - Calculate the price floor with live currency conversion.
// Order of work (and why):
//   1. permission check (merchandiser or commercial manager)
//   2. fetch/choose the USD->BDT rate FIRST, outside the database transaction (never hold a
//      transaction open over a network call)
//   3. in one transaction: gather inputs, refuse on any missing input, compute, store the immutable
//      snapshot (inputs, cost lines, rate card id, FX row id, stale flag) and write the audit record
// =============================================================================
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { AppError, toFailure, type ActionResult } from "@/lib/errors";
import { today, toISODay } from "@/lib/dates";
import { computeFloor } from "./calc";
import { getUsdBdt } from "./fx";
import { gatherInputs } from "./service";

export async function calculatePriceFloorAction(enquiryId: string): Promise<ActionResult<{ id: string; stale: boolean }>> {
  try {
    const user = await requirePermission("pricefloor.run");
    const fx = await getUsdBdt(); // outside the transaction

    const out = await prisma.$transaction(async (tx) => {
      const asOf = toISODay(today());
      const g = await gatherInputs(tx, enquiryId, asOf);
      if (!g.ok) throw new AppError(g.problems.map((p) => p.text).join(" "), "VALIDATION");
      const r = computeFloor({ ...g.inputs, usdBdt: fx.rate });
      const calc = await tx.priceFloorCalc.create({
        data: {
          enquiryId, rateCardId: g.rateCardId, fxRateId: fx.id, fxStale: fx.stale, fxRateValue: fx.rate,
          asOfDate: new Date(`${asOf}T00:00:00.000Z`), quantity: g.quantity, smv: g.smv,
          inputs: g.snapshot as object, lines: r.lines as unknown as object, inputsHash: g.hash,
          floorBdt: r.floorBdt, floorUsd: r.floorUsd, targetUsd: r.targetUsd, marginAtTargetPct: r.marginAtTargetPct, status: r.status,
          createdByName: user.name,
        },
      });
      await writeAudit(tx, user, {
        action: "pricefloor.calculate", entity: "PriceFloorCalc", entityId: calc.id,
        after: { enquiryId, floorUsd: r.floorUsd, targetUsd: r.targetUsd, status: r.status, usdBdt: fx.rate, fxStale: fx.stale, rateCardId: g.rateCardId },
      });
      return calc.id;
    }, { timeout: 15_000 });

    revalidatePath(`/enquiries/${enquiryId}/costing`);
    return { ok: true, data: { id: out, stale: fx.stale }, message: fx.stale ? "Price floor calculated with a STALE exchange rate" : "Price floor calculated" };
  } catch (e) {
    return toFailure(e);
  }
}
