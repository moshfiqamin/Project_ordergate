// Gathers the price floor and the backward schedule, then stores one immutable, versioned verdict.
import { createHash } from "node:crypto";
import type { Tx } from "@/lib/prisma";
import type { SessionUser } from "@/lib/rbac";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";
import { today, toISODay, parseDay } from "@/lib/dates";
import { efficiencyOn } from "@/modules/module2/production-lines/calc";
import { runFeasibility } from "@/modules/module2/feasibility-check/service";
import { gatherInputs } from "../price-floor/service";
import { stableStringify } from "../price-floor/calc";
import { decideVerdict, findFeasibleShipDate } from "./calc";

/** Fingerprint of everything on the enquiry that a verdict depends on; null when inputs are missing. */
export async function inputsFingerprint(tx: Tx, enquiryId: string) {
  const g = await gatherInputs(tx, enquiryId, toISODay(today()));
  if (!g.ok) return { g, hash: null };
  const e = await tx.enquiry.findUniqueOrThrow({ where: { id: enquiryId }, include: { bulletin: true, consumption: true } });
  const hash = createHash("sha256").update(stableStringify({
    price: g.hash, qty: e.quantity, target: String(e.targetPricePerPc), ship: toISODay(e.shipmentDate),
    minutes: String(e.bulletin?.totalMinutes), lead: e.consumption?.supplierLeadDays,
  })).digest("hex");
  return { g, hash };
}

export async function createVerdict(tx: Tx, user: SessionUser, enquiryId: string) {
  const { g, hash } = await inputsFingerprint(tx, enquiryId);
  if (!g.ok || !hash) throw new AppError(!g.ok ? g.problems.map((p) => p.text).join(" ") : "Inputs are missing.", "VALIDATION");
  const calc = await tx.priceFloorCalc.findFirst({ where: { enquiryId }, orderBy: { createdAt: "desc" }, include: { rateCard: true } });
  if (!calc) throw new AppError("Calculate the price floor first (Costing tab).", "VALIDATION");
  if (calc.inputsHash !== g.hash) throw new AppError("The costing inputs changed since the last price floor. Recalculate it on the Costing tab first.", "CONFLICT");
  const run = await runFeasibility(tx, enquiryId);
  if (!run?.input || !run.result) throw new AppError("Build the operation bulletin first.", "VALIDATION");
  const r = run.result;
  const revisedShipDate = r.feasible ? null : findFeasibleShipDate(run.input);
  const floorUsd = Number(calc.floorUsd), targetUsd = Number(calc.targetUsd);
  const d = decideVerdict({ floorUsd, targetUsd, lossMaking: calc.status === "LOSS_MAKING", feasible: r.feasible, constraint: r.constraint, why: r.headline, revisedShipDate });

  const day = toISODay(run.input.today);
  const assumptions = {
    smv: Number(calc.smv), quantity: calc.quantity, requiredMinutes: r.requiredMinutes, supplierLeadDays: run.input.supplierLeadDays, leadTimes: run.input.lead,
    rateCardFrom: toISODay(calc.rateCard.effectiveFrom), costMinuteRate: Number(calc.rateCard.costMinuteRate), overheadRatePerMin: Number(calc.rateCard.overheadRatePerMin),
    commissionPct: Number(calc.rateCard.commissionPct), minMarginPct: Number(calc.rateCard.minMarginPct),
    usdBdt: Number(calc.fxRateValue), fxStale: calc.fxStale,
    lines: run.input.lines.map((l) => ({ code: l.code, efficiencyPct: efficiencyOn(l.revisions, day) })),
    feasible: r.feasible, windowFreeMinutes: r.windowFreeMinutes, earliestSewStart: r.earliestSewStart, sewEnd: r.sewEnd, latestStart: r.latestStart,
    revisedShipDate,
  };
  const last = await tx.verdict.aggregate({ where: { enquiryId }, _max: { version: true } });
  const v = await tx.verdict.create({
    data: {
      enquiryId, calcId: calc.id, version: (last._max.version ?? 0) + 1, outcome: d.outcome, constraint: d.constraint, headline: d.headline,
      floorUsd, targetUsd, shipmentDate: parseDay(run.enquiry.shipmentDate)!, counterPriceUsd: d.counterPriceUsd,
      counterShipDate: d.counterShipDate ? parseDay(d.counterShipDate) : null, assumptions, inputsHash: hash, createdByName: user.name,
    },
  });
  await writeAudit(tx, user, { action: "verdict.create", entity: "Verdict", entityId: v.id, after: { enquiryId, outcome: v.outcome, constraint: v.constraint, version: v.version } });
  return v;
}
