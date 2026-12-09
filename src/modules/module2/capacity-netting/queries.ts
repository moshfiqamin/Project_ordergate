import "server-only";
// =============================================================================
// MODULE 2 / FEATURE 3 - free capacity = available - committed - held, per line per week.
// "Counting" allocations: COMMITTED always, HELD only until it expires. RELEASED never.
// =============================================================================
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { addDays, toISODay, weekStartSat } from "@/lib/dates";
import { loadPlanningContext } from "@/modules/common/planning-context";
import { lineWeeks } from "@/modules/module2/capacity-calendar/calc";
import { allocKey, type AllocatedMap } from "@/modules/module2/feasibility-check/calc";
import { netWeek } from "./calc";

type Db = Prisma.TransactionClient | typeof prisma;

/** Allocations that currently consume capacity (committed, or held and not yet expired). */
const counting = (now: Date): Prisma.CapacityAllocationWhereInput => ({
  OR: [{ status: "COMMITTED" }, { status: "HELD", expiresAt: { gt: now } }],
});

/** minutes already taken per line-week, optionally ignoring one enquiry's own rows */
export async function getAllocatedMap(db: Db, opts: { excludeEnquiryId?: string } = {}): Promise<AllocatedMap> {
  const rows = await db.capacityAllocation.findMany({ where: { ...counting(new Date()), ...(opts.excludeEnquiryId ? { enquiryId: { not: opts.excludeEnquiryId } } : {}) } });
  const map: AllocatedMap = new Map();
  for (const r of rows) map.set(allocKey(r.lineId, toISODay(r.weekStart)), (map.get(allocKey(r.lineId, toISODay(r.weekStart))) ?? 0) + r.minutes);
  return map;
}

export async function getFreeCapacity(from: Date, to: Date) {
  const now = new Date();
  // planning context and allocations do not depend on each other: fetch them in parallel
  const [plan, allocs] = await Promise.all([
    loadPlanningContext(),
    prisma.capacityAllocation.findMany({ where: { weekStart: { gte: weekStartSat(from), lte: to }, status: { in: ["COMMITTED", "HELD"] } } }),
  ]);
  const weeks: string[] = [];
  for (let ws = weekStartSat(from); ws <= to; ws = addDays(ws, 7)) weeks.push(toISODay(ws));
  const rows = plan.lines.filter((l) => l.active).flatMap((line) =>
    weeks.map((w) => {
      const ws = new Date(`${w}T00:00:00Z`);
      const available = lineWeeks(line, plan.ctx, ws, addDays(ws, 6))[0]?.minutes ?? 0;
      const mine = allocs.filter((a) => a.lineId === line.id && toISODay(a.weekStart) === w);
      const committed = mine.filter((a) => a.status === "COMMITTED").reduce((s, a) => s + a.minutes, 0);
      const held = mine.filter((a) => a.status === "HELD" && a.expiresAt && a.expiresAt > now).reduce((s, a) => s + a.minutes, 0);
      return { lineId: line.id, lineCode: line.code, lineName: line.name, weekStart: w, available, committed, held, ...netWeek(available, committed, held) };
    }),
  );
  return { weeks, rows, lines: plan.lines.filter((l) => l.active).map((l) => ({ id: l.id, code: l.code, name: l.name })) };
}

export async function listReservations() {
  const rows = await prisma.capacityAllocation.findMany({ where: { status: { in: ["COMMITTED", "HELD"] } }, include: { enquiry: true, line: true }, orderBy: [{ enquiryId: "asc" }, { weekStart: "asc" }] });
  const now = new Date();
  const by = new Map<string, { enquiryId: string; reference: string; buyerName: string; status: "HELD" | "COMMITTED"; minutes: number; expiresAt: string | null; expired: boolean; lines: Set<string>; from: string; to: string }>();
  for (const r of rows) {
    const g = by.get(r.enquiryId) ?? { enquiryId: r.enquiryId, reference: r.enquiry.reference, buyerName: r.enquiry.buyerName, status: r.status as "HELD" | "COMMITTED", minutes: 0, expiresAt: r.expiresAt?.toISOString() ?? null, expired: r.status === "HELD" && !!r.expiresAt && r.expiresAt <= now, lines: new Set<string>(), from: toISODay(r.weekStart), to: toISODay(r.weekStart) };
    g.minutes += r.minutes; g.lines.add(r.line.code); g.to = toISODay(r.weekStart);
    by.set(r.enquiryId, g);
  }
  return [...by.values()].map((g) => ({ ...g, lines: [...g.lines] }));
}
