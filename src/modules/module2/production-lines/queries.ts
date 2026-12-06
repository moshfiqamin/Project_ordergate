import "server-only";
// MODULE 2 / FEATURE 1 - read side: lines with their CURRENT efficiency and derived daily capacity.
import { prisma } from "@/lib/prisma";
import { toISODay, today } from "@/lib/dates";
import { dailyCapacity, efficiencyOn } from "./calc";

export type LineView = Awaited<ReturnType<typeof listLines>>[number];

export async function listLines() {
  const lines = await prisma.productionLine.findMany({ include: { efficiencyRevisions: { orderBy: { effectiveFrom: "asc" } } }, orderBy: { code: "asc" } });
  const now = toISODay(today());
  return lines.map((l) => {
    const revs = l.efficiencyRevisions.map((r) => ({ id: r.id, pct: Number(r.efficiencyPct), effectiveFrom: toISODay(r.effectiveFrom), reason: r.reason, createdByName: r.createdByName }));
    const eff = efficiencyOn(revs.map((r) => ({ from: r.effectiveFrom, pct: r.pct })), now);
    return {
      id: l.id, code: l.code, name: l.name, operatorCount: l.operatorCount, hoursPerDay: Number(l.hoursPerDay), categories: l.categories,
      active: l.active, floorNote: l.floorNote, imageUrl: l.imageUrl ?? "/img/line-wide.jpg",
      efficiency: eff, dailyCapacity: dailyCapacity(l.operatorCount, Number(l.hoursPerDay), eff), revisions: revs,
    };
  });
}

export async function categoryOptions() {
  const [styles, lines] = await Promise.all([prisma.style.findMany({ select: { category: true } }), prisma.productionLine.findMany({ select: { categories: true } })]);
  return [...new Set([...styles.map((s) => s.category), ...lines.flatMap((l) => l.categories)])].sort();
}
