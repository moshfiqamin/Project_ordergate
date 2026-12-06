// =============================================================================
// MODULE 2 / FEATURE 3 - capacity netting maths (pure, unit-tested).
//   free = available - committed - held          (per line, per factory week)
// planAllocation() decides HOW MANY minutes of each line-week an enquiry should reserve:
// it fills the latest weeks first (just-in-time) from the lines' free pools, pro-rating a
// partial week at the edges of the scheduling window.
// =============================================================================
import { addDays, parseDay, toISODay, weekStartSat } from "@/lib/dates";
import { lineWeeks } from "../capacity-calendar/calc";
import { allocKey, type FeasibilityInput } from "../feasibility-check/calc";

export type AllocationCell = { lineId: string; weekStart: string; minutes: number };

/** Net one line-week. A negative `free` means the week is over-committed (e.g. after an Eid block was added). */
export function netWeek(available: number, committed: number, held: number) {
  const free = available - committed - held;
  return { free, utilisationPct: available > 0 ? Math.round(((committed + held) / available) * 100) : committed + held > 0 ? 100 : 0, overCommitted: free < 0 };
}

export function planAllocation(input: FeasibilityInput, sewEnd: string, earliestSewStart: string): AllocationCell[] {
  const end = parseDay(sewEnd)!, start = parseDay(earliestSewStart)!;
  const lines = [...input.lines].sort((a, b) => a.code.localeCompare(b.code));
  let remaining = input.requiredMinutes;
  const cells: { lineId: string; weekStart: string; exact: number }[] = [];

  for (let ws = weekStartSat(end); ws >= weekStartSat(start) && remaining > 0; ws = addDays(ws, -7)) {
    const we = addDays(ws, 6);
    for (const line of lines) {
      if (remaining <= 0) break;
      const weekAvail = lineWeeks(line, input.ctx, ws, we)[0]?.minutes ?? 0;
      if (weekAvail === 0) continue;
      const inWindow = lineWeeks(line, input.ctx, ws < start ? start : ws, we > end ? end : we).reduce((s, r) => s + r.minutes, 0);
      const free = Math.max(0, weekAvail - (input.allocated.get(allocKey(line.id, toISODay(ws))) ?? 0));
      const usable = (free * inWindow) / weekAvail; // only the part of the week inside the window
      const take = Math.min(usable, remaining);
      if (take > 0) { cells.push({ lineId: line.id, weekStart: toISODay(ws), exact: take }); remaining -= take; }
    }
  }
  const out = cells.map((c) => ({ lineId: c.lineId, weekStart: c.weekStart, minutes: Math.round(c.exact) })).filter((c) => c.minutes > 0);
  // rounding can leave a few minutes over/under; put the difference on the biggest cell
  const diff = input.requiredMinutes - out.reduce((s, c) => s + c.minutes, 0);
  if (out.length && remaining < 1 && Math.abs(diff) <= out.length) out.sort((a, b) => b.minutes - a.minutes)[0].minutes += diff;
  return out;
}
