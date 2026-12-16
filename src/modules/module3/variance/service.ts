// Reads each confirmed order with what was assumed and what was achieved.
import { prisma } from "@/lib/prisma";
import { toISODay } from "@/lib/dates";
import { efficiencyOn } from "@/modules/module2/production-lines/calc";
import { orderEconomics, pctDiff, styleVariance, type LineActual } from "./calc";

export async function listOrders(enquiryId?: string) {
  const rows = await prisma.enquiry.findMany({
    where: { id: enquiryId, status: "CONFIRMED" }, orderBy: { reference: "asc" },
    include: {
      style: true, bulletin: true,
      allocations: { where: { status: "COMMITTED" }, include: { line: { include: { efficiencyRevisions: true } } } },
      actuals: { include: { line: true } },
      quotations: { where: { status: "CONFIRMED" }, orderBy: { version: "desc" }, take: 1, include: { verdict: { include: { overrides: { orderBy: { createdAt: "desc" }, take: 1 } } } } },
      priceFloors: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  return rows.map((e) => {
    const q = e.quotations[0];
    const snap = q?.snapshot as { lines?: { lineId: string; efficiencyPct: number }[]; costLines?: { key: string; bdt: number }[]; costInputs?: { commissionPct: number } } | undefined;
    const assumedSmv = Number(q?.smv ?? e.bulletin?.totalSmv ?? 0);
    const lines = [...new Map(e.allocations.map((a) => [a.lineId, a])).values()].map((a) => {
      const saved = e.actuals.find((x) => x.lineId === a.lineId);
      const revisions = a.line.efficiencyRevisions.map((r) => ({ from: toISODay(r.effectiveFrom), pct: Number(r.efficiencyPct) }));
      const assumedEff = saved ? Number(saved.assumedEfficiencyPct) : snap?.lines?.find((l) => l.lineId === a.lineId)?.efficiencyPct ?? efficiencyOn(revisions, toISODay(a.createdAt));
      return {
        lineId: a.lineId, lineCode: a.line.code, lineName: a.line.name,
        minutes: e.allocations.filter((x) => x.lineId === a.lineId).reduce((s, x) => s + x.minutes, 0),
        assumedSmv: saved ? Number(saved.assumedSmv) : assumedSmv, assumedEff,
        currentEff: efficiencyOn(revisions, toISODay(new Date())),
        actualSmv: saved ? Number(saved.actualSmv) : null, actualEff: saved ? Number(saved.actualEfficiencyPct) : null, note: saved?.note ?? "",
        effDiffPct: saved ? pctDiff(Number(saved.actualEfficiencyPct), assumedEff) : null,
        smvDiffPct: saved ? pctDiff(Number(saved.actualSmv), Number(saved.assumedSmv)) : null,
      };
    });
    const recorded: LineActual[] = lines.filter((l) => l.actualSmv !== null).map((l) => ({ lineCode: l.lineCode, minutes: l.minutes, assumedSmv: l.assumedSmv, actualSmv: l.actualSmv!, assumedEff: l.assumedEff, actualEff: l.actualEff! }));
    const calc = e.priceFloors[0];
    const costLines = snap?.costLines ?? (calc?.lines as { key: string; bdt: number }[] | undefined);
    const inputs = snap?.costInputs ?? (calc?.inputs as { commissionPct: number } | undefined);
    const bdt = (...keys: string[]) => (costLines ?? []).filter((l) => keys.includes(l.key)).reduce((s, l) => s + l.bdt, 0);
    const override = q?.verdict.overrides[0];
    const priceUsd = Number(q?.priceUsd ?? e.targetPricePerPc);
    const economics = recorded.length && costLines && inputs
      ? orderEconomics({ priceUsd, floorUsd: Number(q?.floorUsd ?? calc.floorUsd), commissionPct: inputs.commissionPct, usdBdt: Number(q?.fxRateValue ?? calc.fxRateValue), materialBdt: bdt("fabric", "trims", "freight"), conversionBdt: bdt("making", "overhead"), rows: recorded })
      : null;
    return {
      id: e.id, reference: e.reference, buyerName: e.buyerName, style: `${e.style.code} ${e.style.name}`, quantity: e.quantity, priceUsd,
      quotation: q?.reference ?? null, confirmedAt: q?.closedAt ?? e.updatedAt, override: override ? { by: override.createdByName, reason: override.reason } : null,
      lines, recorded: recorded.length, style_: recorded.length ? styleVariance(recorded) : null, economics,
    };
  });
}

export type Order = Awaited<ReturnType<typeof listOrders>>[number];

/** The biggest reason an order earned less than planned, in words. */
export function mainCause(o: Order) {
  if (!o.economics) return "No actuals yet";
  const names = { override: "Price override below the floor", smv: "SMV higher than assumed", efficiency: "Line efficiency lower than assumed" } as const;
  const worst = (Object.keys(names) as (keyof typeof names)[]).map((k) => [k, o.economics!.effects[k]] as const).filter(([, v]) => v < -0.00005).sort((a, b) => a[1] - b[1])[0];
  return worst ? names[worst[0]] : "No erosion";
}
