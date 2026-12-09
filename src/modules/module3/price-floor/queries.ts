import "server-only";
// MODULE 3 / FEATURE 2 - read side for the enquiry "Costing" tab.
import { prisma } from "@/lib/prisma";
import { toISODay, today } from "@/lib/dates";
import { gatherInputs } from "./service";
import type { CostLine, PriceStatus } from "./calc";

export type CalcView = {
  id: string; createdAt: string; createdByName: string; asOfDate: string;
  floorUsd: number; floorBdt: number; targetUsd: number; marginAtTargetPct: number; status: PriceStatus;
  fxRate: number; fxStale: boolean; fxSource: string; fxSourceUpdatedAt: string;
  rateCardFrom: string; smv: number; quantity: number; lines: CostLine[];
  inputsChanged: boolean;
};

export async function getCostingPage(enquiryId: string) {
  const e = await prisma.enquiry.findUnique({ where: { id: enquiryId }, include: { style: true } });
  if (!e) return null;
  // Readiness is evaluated on today's date (Asia/Dhaka), the same day a new calculation would use.
  const g = await gatherInputs(prisma, enquiryId, toISODay(today()));
  const rows = await prisma.priceFloorCalc.findMany({ where: { enquiryId }, orderBy: { createdAt: "desc" }, take: 10, include: { rateCard: true, fxRate: true } });
  const calcs: CalcView[] = rows.map((c, i) => ({
    id: c.id, createdAt: c.createdAt.toISOString(), createdByName: c.createdByName, asOfDate: toISODay(c.asOfDate),
    floorUsd: Number(c.floorUsd), floorBdt: Number(c.floorBdt), targetUsd: Number(c.targetUsd), marginAtTargetPct: Number(c.marginAtTargetPct), status: c.status,
    fxRate: Number(c.fxRateValue), fxStale: c.fxStale, fxSource: c.fxRate.source, fxSourceUpdatedAt: c.fxRate.sourceUpdatedAt.toISOString(),
    rateCardFrom: toISODay(c.rateCard.effectiveFrom), smv: Number(c.smv), quantity: c.quantity, lines: c.lines as unknown as CostLine[],
    // only the newest calculation is compared against the live inputs
    inputsChanged: i === 0 && g.ok ? g.hash !== c.inputsHash : false,
  }));
  return {
    enquiry: { id: e.id, reference: e.reference, quantity: e.quantity, status: e.status, targetPricePerPc: Number(e.targetPricePerPc), style: { code: e.style.code, name: e.style.name } },
    problems: g.ok ? [] : g.problems,
    calcs,
  };
}
