// =============================================================================
// Loads everything the pure planning maths (module2 calc.ts files) needs from the
// database, in the plain shapes those functions expect:
//   factory settings (lead times, weekly off), active lines with efficiency history,
//   and the non-revoked calendar exceptions.
// Shared by Module 1 (latest fabric in-house date) and Module 2 (calendar, netting,
// feasibility), and by the seed script. No "server-only" so tsx can import it.
// =============================================================================
import { prisma } from "@/lib/prisma";
import { toISODay } from "@/lib/dates";
import type { CalendarCtx, ExceptionRow, LineInput } from "@/modules/module2/capacity-calendar/calc";
import type { LeadTimes } from "@/modules/module2/feasibility-check/calc";

export type PlanningContext = {
  weeklyOff: number[];
  lead: LeadTimes;
  holdValidityDays: number;
  lines: LineInput[]; // ALL lines (active and inactive); filter by `active` where needed
  ctx: CalendarCtx;
};

export const DEFAULT_SETTINGS = {
  weeklyOffDays: [5],
  bookingDays: 2,
  packingDays: 2,
  finishingDays: 3,
  cuttingDays: 2,
  fabricBufferDays: 3,
  holdValidityDays: 7,
};

export async function loadPlanningContext(): Promise<PlanningContext> {
  const [settings, lines, exceptions] = await Promise.all([
    prisma.factorySettings.findUnique({ where: { id: 1 } }),
    prisma.productionLine.findMany({
      include: { efficiencyRevisions: { orderBy: { effectiveFrom: "asc" } } },
      orderBy: { code: "asc" },
    }),
    prisma.calendarException.findMany({ where: { revokedAt: null }, orderBy: { startDate: "asc" } }),
  ]);
  const s = settings ?? { id: 1, updatedAt: new Date(), ...DEFAULT_SETTINGS };

  const lineInputs: LineInput[] = lines.map((l) => ({
    id: l.id,
    code: l.code,
    name: l.name,
    operators: l.operatorCount,
    hours: Number(l.hoursPerDay),
    categories: l.categories,
    active: l.active,
    revisions: l.efficiencyRevisions.map((r) => ({ from: toISODay(r.effectiveFrom), pct: Number(r.efficiencyPct) })),
  }));

  const exceptionRows: ExceptionRow[] = exceptions.map((e) => ({
    id: e.id,
    type: e.type,
    start: toISODay(e.startDate),
    end: toISODay(e.endDate),
    lineId: e.lineId,
    extraHours: e.extraHours === null ? null : Number(e.extraHours),
    reason: e.reason,
  }));

  return {
    weeklyOff: s.weeklyOffDays,
    lead: {
      bookingDays: s.bookingDays,
      packingDays: s.packingDays,
      finishingDays: s.finishingDays,
      cuttingDays: s.cuttingDays,
      fabricBufferDays: s.fabricBufferDays,
    },
    holdValidityDays: s.holdValidityDays,
    lines: lineInputs,
    ctx: { weeklyOff: s.weeklyOffDays, exceptions: exceptionRows },
  };
}
