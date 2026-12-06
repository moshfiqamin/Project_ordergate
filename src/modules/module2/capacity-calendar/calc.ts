// =============================================================================
// MODULE 2 / FEATURE 2 - Working-day capacity calendar: pure maths.
//   * dayInfo()  decides IF a line runs on a date (this feature)
//   * lineMinutesOn() combines that with HOW productive the line is (feature 1)
// =============================================================================
import { addDays, eachDay, toISODay, weekStartSat, parseDay } from "@/lib/dates";
import { dailyCapacity, efficiencyOn, type EfficiencyPoint } from "../production-lines/calc";

export type ExceptionType = "HOLIDAY" | "EID_SHUTDOWN" | "COMPENSATING_DAY" | "OVERTIME" | "MAINTENANCE";

export type ExceptionRow = {
  id?: string;
  type: ExceptionType;
  start: string; // ISO day
  end: string; // ISO day (inclusive)
  lineId: string | null; // null = whole factory
  extraHours: number | null;
  reason?: string;
};

export type CalendarCtx = { weeklyOff: number[]; exceptions: ExceptionRow[] };

export type DayTag = "normal" | "weekly_off" | "holiday" | "eid" | "comp" | "overtime" | "maint";
export type DayInfo = { works: boolean; tag: DayTag; extraHours: number; reason?: string };

const covers = (e: ExceptionRow, iso: string) => e.start <= iso && iso <= e.end;
const appliesTo = (e: ExceptionRow, lineId?: string) => e.lineId === null || e.lineId === lineId;

/**
 * Does the factory (or one line, when lineId is given) run on this day?
 * Precedence: closure (holiday/Eid) > maintenance > weekly off (unless a compensating
 * working day cancels it) > normal. Overtime only adds hours to a day that runs.
 */
export function dayInfo(ctx: CalendarCtx, day: Date, lineId?: string): DayInfo {
  const iso = toISODay(day);
  const closure = ctx.exceptions.find(
    (e) => (e.type === "HOLIDAY" || e.type === "EID_SHUTDOWN") && covers(e, iso) && appliesTo(e, lineId),
  );
  if (closure) {
    return { works: false, tag: closure.type === "EID_SHUTDOWN" ? "eid" : "holiday", extraHours: 0, reason: closure.reason };
  }
  // Maintenance blocks a single line (when no line is asked for we are describing the factory, so skip it)
  if (lineId) {
    const maint = ctx.exceptions.find((e) => e.type === "MAINTENANCE" && covers(e, iso) && appliesTo(e, lineId));
    if (maint) return { works: false, tag: "maint", extraHours: 0, reason: maint.reason };
  }
  const comp = ctx.exceptions.find((e) => e.type === "COMPENSATING_DAY" && covers(e, iso) && appliesTo(e, lineId));
  const isWeeklyOff = ctx.weeklyOff.includes(day.getUTCDay());
  if (isWeeklyOff && !comp) return { works: false, tag: "weekly_off", extraHours: 0 };
  const ot = ctx.exceptions.filter((e) => e.type === "OVERTIME" && covers(e, iso) && appliesTo(e, lineId));
  const extra = ot.reduce((s, e) => s + (e.extraHours ?? 0), 0);
  return { works: true, tag: comp ? "comp" : extra > 0 ? "overtime" : "normal", extraHours: extra, reason: (comp ?? ot[0])?.reason };
}

export type LineInput = {
  id: string;
  code: string;
  name: string;
  operators: number;
  hours: number;
  categories: string[];
  active: boolean;
  revisions: EfficiencyPoint[];
};

/** Production minutes one line can deliver on one day (0 when it does not run). */
export function lineMinutesOn(line: LineInput, ctx: CalendarCtx, day: Date): number {
  const info = dayInfo(ctx, day, line.id);
  if (!info.works) return 0;
  const eff = efficiencyOn(line.revisions, toISODay(day));
  return dailyCapacity(line.operators, line.hours + info.extraHours, eff);
}

export type WeekRow = { weekStart: string; weekEnd: string; days: number; minutes: number };

/** Working days + available minutes of one line for each factory week touching [from, to]. */
export function lineWeeks(line: LineInput, ctx: CalendarCtx, from: Date, to: Date): WeekRow[] {
  const rows = new Map<string, WeekRow>();
  for (let ws = weekStartSat(from); ws <= to; ws = addDays(ws, 7)) {
    rows.set(toISODay(ws), { weekStart: toISODay(ws), weekEnd: toISODay(addDays(ws, 6)), days: 0, minutes: 0 });
  }
  for (const d of eachDay(from, to)) {
    const row = rows.get(toISODay(weekStartSat(d)))!;
    const m = lineMinutesOn(line, ctx, d);
    if (dayInfo(ctx, d, line.id).works) row.days += 1;
    row.minutes += m;
  }
  return [...rows.values()];
}

/** Count factory working days in [from, to] (any line-independent day that runs). */
export function factoryWorkingDays(ctx: CalendarCtx, from: Date, to: Date): number {
  return eachDay(from, to).filter((d) => dayInfo(ctx, d).works).length;
}

/** Walk back `n` factory working days from `from` (n=0 returns the nearest working day on/before). */
export function backWorkingDays(ctx: CalendarCtx, from: Date, n: number): Date {
  let d = from;
  let guard = 0;
  while (!dayInfo(ctx, d).works && guard++ < 400) d = addDays(d, -1);
  let left = n;
  while (left > 0 && guard++ < 800) {
    d = addDays(d, -1);
    if (dayInfo(ctx, d).works) left -= 1;
  }
  return d;
}

export { parseDay };
