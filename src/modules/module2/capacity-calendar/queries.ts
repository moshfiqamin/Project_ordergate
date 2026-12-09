import "server-only";
// =============================================================================
// MODULE 2 / FEATURE 2 - builds one month of the working-day calendar.
// dayInfo() (pure, calc.ts) decides if the factory / each line runs; lineWeeks() turns
// that into working days and available minutes per week, combining with line capacity.
// =============================================================================
import { addDays, eachDay, parseDay, toISODay, weekStartSat, fmtShort } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { loadPlanningContext } from "@/modules/common/planning-context";
import { dayInfo, lineWeeks, type DayTag } from "./calc";

export function monthBounds(m: string) {
  const first = parseDay(`${m}-01`)!;
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
  return { first, last };
}

export async function getCalendarMonth(m: string) {
  const plan = await loadPlanningContext();
  const { first, last } = monthBounds(m);
  const gridStart = weekStartSat(first);
  const gridEnd = addDays(weekStartSat(last), 6);
  const activeLines = plan.lines.filter((l) => l.active);

  const days = eachDay(gridStart, gridEnd).map((d) => {
    const iso = toISODay(d);
    const info = dayInfo(plan.ctx, d);
    const maint = plan.ctx.exceptions.filter((e) => e.type === "MAINTENANCE" && e.start <= iso && iso <= e.end);
    const tag: DayTag = info.works && maint.length ? "maint" : info.tag;
    const label = maint.length && info.works ? `${maint.map((x) => plan.lines.find((l) => l.id === x.lineId)?.code.replace("LN-0", "L")).join(", ")} maintenance` : info.tag === "overtime" ? `Overtime +${info.extraHours}h` : info.tag === "comp" ? "Compensating" : info.tag === "eid" ? "Eid shutdown" : info.tag === "holiday" ? "Govt. holiday" : info.tag === "weekly_off" ? "Weekly off" : "";
    return {
      iso, day: d.getUTCDate(), inMonth: d >= first && d <= last, tag, label, reason: info.reason ?? null, works: info.works,
      lines: activeLines.map((l) => ({ code: l.code.replace("LN-0", "L"), on: dayInfo(plan.ctx, d, l.id).works })),
    };
  });

  // working days + available minutes per week of THIS month, per line and in total
  const weekRows: { weekStart: string; label: string; days: number }[] = [];
  const lineTotals = activeLines.map((l) => ({ id: l.id, name: l.name, days: 0, minutes: 0 }));
  for (let ws = gridStart; ws <= gridEnd; ws = addDays(ws, 7)) {
    const from = ws < first ? first : ws;
    const to = addDays(ws, 6) > last ? last : addDays(ws, 6);
    if (from > to) continue;
    const factoryDays = eachDay(from, to).filter((d) => dayInfo(plan.ctx, d).works).length;
    weekRows.push({ weekStart: toISODay(ws), label: `${fmtShort(from)} to ${fmtShort(to)}`, days: factoryDays });
  }
  activeLines.forEach((l, i) => {
    const rows = lineWeeks(l, plan.ctx, first, last);
    lineTotals[i].days = rows.reduce((s, r) => s + r.days, 0);
    lineTotals[i].minutes = rows.reduce((s, r) => s + r.minutes, 0);
  });

  // the two reads are independent, so run them together
  const [exceptions, upcoming] = await Promise.all([
    prisma.calendarException.findMany({
      where: { revokedAt: null, startDate: { lte: last }, endDate: { gte: first } }, include: { line: true }, orderBy: { startDate: "asc" },
    }),
    prisma.calendarException.findFirst({ where: { revokedAt: null, endDate: { gte: new Date() } }, orderBy: { startDate: "asc" } }),
  ]);

  const monthDays = days.filter((d) => d.inMonth);
  return {
    days, weekRows, lineTotals, monthWorkingDays: monthDays.filter((d) => d.works).length,
    exceptions: exceptions.map((e) => ({ id: e.id, type: e.type, start: toISODay(e.startDate), end: toISODay(e.endDate), reason: e.reason, lineCode: e.line?.code ?? null, extraHours: e.extraHours ? Number(e.extraHours) : null, by: e.createdByName })),
    lines: plan.lines.filter((l) => l.active).map((l) => ({ id: l.id, code: l.code, name: l.name })),
    settings: { weeklyOffDays: plan.weeklyOff, ...plan.lead, holdValidityDays: plan.holdValidityDays },
    nextException: upcoming ? { month: toISODay(upcoming.startDate).slice(0, 7), type: upcoming.type, start: toISODay(upcoming.startDate) } : null,
  };
}
