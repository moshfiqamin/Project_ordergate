// =============================================================================
// MODULE 2 / FEATURE 4 - Backward-schedule feasibility check: pure maths.
//
// Idea: start at the buyer's ship date and walk BACKWARDS through the pipeline
//   ship date -> booking -> packing -> finishing -> [SEWING ends]
//   sewing needs `requiredMinutes` of FREE line capacity (walk back day by day)
//   -> [SEWING starts = latest start] -> cutting -> fabric buffer -> [fabric in-house]
// then compare against TODAY (and against the supplier lead time for fabric).
//
// Free capacity of a line-week is (available - already held/committed). Inside a partial
// week we pro-rate that free amount over the week's working minutes (documented
// approximation: we do not allocate per day in the database, only per week).
// =============================================================================
import { addDays, diffDays, toISODay, weekStartSat, eachDay } from "@/lib/dates";
import { dayInfo, lineMinutesOn, lineWeeks, backWorkingDays, type CalendarCtx, type LineInput } from "../capacity-calendar/calc";

export type LeadTimes = {
  bookingDays: number;
  packingDays: number;
  finishingDays: number;
  cuttingDays: number;
  fabricBufferDays: number;
};

/** key = `${lineId}|${weekStartISO}` -> minutes already HELD or COMMITTED by OTHER enquiries */
export type AllocatedMap = Map<string, number>;
export const allocKey = (lineId: string, weekStartISO: string) => `${lineId}|${weekStartISO}`;

export type Constraint = "NONE" | "CAPACITY" | "FABRIC_LEAD_TIME" | "SHIP_DATE_TOO_SOON" | "NO_BULLETIN" | "NO_LINES";

export type FeasibilityInput = {
  today: Date;
  shipmentDate: Date;
  requiredMinutes: number;
  supplierLeadDays: number;
  lead: LeadTimes;
  lines: LineInput[]; // already filtered to the lines eligible for this style's category
  ctx: CalendarCtx;
  allocated: AllocatedMap;
};

export type TimelineStep = { key: string; label: string; date: string };
export type WeekFree = { lineId: string; lineCode: string; weekStart: string; availableMinutes: number; freeMinutes: number };

export type FeasibilityResult = {
  feasible: boolean;
  constraint: Constraint;
  headline: string; // one human sentence naming the binding constraint
  sewEnd: string | null;
  earliestSewStart: string | null;
  latestStart: string | null;
  latestFabricInhouse: string | null;
  requiredMinutes: number;
  windowFreeMinutes: number; // free minutes between earliestSewStart and sewEnd
  shortfallMinutes: number;
  slackDays: number | null;
  timeline: TimelineStep[];
  weeks: WeekFree[];
};

/** Free minutes of every eligible line on one day, pro-rated from that line-week's free pool. */
function freeOnDay(input: FeasibilityInput, day: Date, cache: Map<string, number>): number {
  let total = 0;
  for (const line of input.lines) {
    const ws = weekStartSat(day);
    const key = allocKey(line.id, toISODay(ws));
    if (!cache.has(key)) {
      const weekAvail = lineWeeks(line, input.ctx, ws, addDays(ws, 6))[0]?.minutes ?? 0;
      const free = Math.max(0, weekAvail - (input.allocated.get(key) ?? 0));
      cache.set(key, weekAvail === 0 ? 0 : free / weekAvail); // ratio of the week that is still free
    }
    total += lineMinutesOn(line, input.ctx, day) * cache.get(key)!;
  }
  return total;
}

export function backwardSchedule(input: FeasibilityInput): FeasibilityResult {
  const { today, shipmentDate, lead, ctx, requiredMinutes } = input;
  const base = {
    requiredMinutes,
    windowFreeMinutes: 0,
    shortfallMinutes: 0,
    slackDays: null as number | null,
    timeline: [] as TimelineStep[],
    weeks: [] as WeekFree[],
    sewEnd: null as string | null,
    earliestSewStart: null as string | null,
    latestStart: null as string | null,
    latestFabricInhouse: null as string | null,
  };

  if (input.lines.length === 0) {
    return { ...base, feasible: false, constraint: "NO_LINES", headline: "No active production line can run this garment category." };
  }

  // 1. walk back from the ship date through booking, packing, finishing
  const afterSewDays = lead.bookingDays + lead.packingDays + lead.finishingDays;
  const sewEnd = backWorkingDays(ctx, addDays(shipmentDate, -afterSewDays), 0); // nearest working day on/before
  // 2. the earliest sewing could start: fabric must arrive (today + supplier lead), buffer, then cut
  const earliestFabric = addDays(today, input.supplierLeadDays);
  const earliestSewStart = addDays(earliestFabric, lead.fabricBufferDays + lead.cuttingDays);
  base.sewEnd = toISODay(sewEnd);
  base.earliestSewStart = toISODay(earliestSewStart);

  const steps = (latestStart?: Date): TimelineStep[] => {
    const out: TimelineStep[] = [
      { key: "ship", label: "Shipment date", date: toISODay(shipmentDate) },
      { key: "sewEnd", label: "Sewing must end", date: toISODay(sewEnd) },
    ];
    if (latestStart) {
      const cutStart = addDays(latestStart, -lead.cuttingDays);
      out.push(
        { key: "sewStart", label: "Latest sewing start", date: toISODay(latestStart) },
        { key: "cut", label: "Cutting starts", date: toISODay(cutStart) },
        { key: "fabric", label: "Fabric in-house by", date: toISODay(addDays(cutStart, -lead.fabricBufferDays)) },
      );
    }
    out.push({ key: "today", label: "Today", date: toISODay(today) });
    return out;
  };

  // 3. is there even a window?
  if (sewEnd < earliestSewStart) {
    const pipelineAlone = afterSewDays + lead.cuttingDays + lead.fabricBufferDays;
    const fabricIsTheCause = diffDays(shipmentDate, today) > pipelineAlone;
    return {
      ...base,
      feasible: false,
      constraint: fabricIsTheCause ? "FABRIC_LEAD_TIME" : "SHIP_DATE_TOO_SOON",
      headline: fabricIsTheCause
        ? `Fabric lead time (${input.supplierLeadDays} days) closes the window: sewing could not start before ${toISODay(earliestSewStart)}, but must end by ${toISODay(sewEnd)}.`
        : `The ship date is too close: even with no sewing the booking, packing, finishing and cutting steps do not fit before ${toISODay(shipmentDate)}.`,
      timeline: steps(),
    };
  }

  // 4. free capacity inside the window
  const cache = new Map<string, number>();
  const days = eachDay(earliestSewStart, sewEnd);
  const freeByDay = days.map((d) => freeOnDay(input, d, cache));
  const windowFree = Math.floor(freeByDay.reduce((a, b) => a + b, 0)); // floor available (advisor: ceil need, floor supply)

  // per-line-week table for the UI
  const weeks: WeekFree[] = [];
  for (const line of input.lines) {
    for (const w of lineWeeks(line, ctx, earliestSewStart, sewEnd)) {
      const full = lineWeeks(line, ctx, new Date(`${w.weekStart}T00:00:00Z`), addDays(new Date(`${w.weekStart}T00:00:00Z`), 6))[0];
      weeks.push({
        lineId: line.id,
        lineCode: line.code,
        weekStart: w.weekStart,
        availableMinutes: full.minutes,
        freeMinutes: Math.max(0, full.minutes - (input.allocated.get(allocKey(line.id, w.weekStart)) ?? 0)),
      });
    }
  }

  if (windowFree < requiredMinutes) {
    return {
      ...base,
      feasible: false,
      constraint: "CAPACITY",
      headline: `Capacity closes the window: ${requiredMinutes.toLocaleString()} min are needed but only ${windowFree.toLocaleString()} min are free between ${toISODay(earliestSewStart)} and ${toISODay(sewEnd)} (short by ${(requiredMinutes - windowFree).toLocaleString()} min).`,
      windowFreeMinutes: windowFree,
      shortfallMinutes: requiredMinutes - windowFree,
      timeline: steps(),
      weeks,
    };
  }

  // 5. feasible: walk back from sewEnd until the required minutes are covered
  let acc = 0;
  let latestStart = earliestSewStart;
  for (let i = days.length - 1; i >= 0; i--) {
    acc += freeByDay[i];
    if (acc >= requiredMinutes) {
      latestStart = days[i];
      break;
    }
  }
  const slack = diffDays(latestStart, earliestSewStart);
  const cutStart = addDays(latestStart, -lead.cuttingDays);
  return {
    ...base,
    feasible: true,
    constraint: "NONE",
    headline: `Feasible. Sewing must start by ${toISODay(latestStart)}; there are ${slack} calendar days of slack before the earliest possible start.`,
    latestStart: toISODay(latestStart),
    latestFabricInhouse: toISODay(addDays(cutStart, -lead.fabricBufferDays)),
    windowFreeMinutes: windowFree,
    shortfallMinutes: 0,
    slackDays: slack,
    timeline: steps(latestStart),
    weeks,
  };
}

/**
 * Module 1 / Feature 4 helper: when must fabric be in-house, ignoring other orders' load?
 * (a backward walk with an empty allocation map and no earliest-start floor)
 */
export function latestFabricIgnoringLoad(args: {
  shipmentDate: Date;
  requiredMinutes: number;
  lead: LeadTimes;
  lines: LineInput[];
  ctx: CalendarCtx;
}): { latestStart: Date; latestFabric: Date } {
  const { shipmentDate, requiredMinutes, lead, lines, ctx } = args;
  const sewEnd = backWorkingDays(ctx, addDays(shipmentDate, -(lead.bookingDays + lead.packingDays + lead.finishingDays)), 0);
  let acc = 0;
  let d = sewEnd;
  let guard = 0;
  // with no lines or no minutes there is nothing to walk: fall back to sewEnd
  while (requiredMinutes > 0 && lines.length > 0 && guard++ < 730) {
    for (const l of lines) acc += lineMinutesOn(l, ctx, d);
    if (acc >= requiredMinutes) break;
    d = addDays(d, -1);
  }
  const latestStart = d;
  return { latestStart, latestFabric: addDays(addDays(latestStart, -lead.cuttingDays), -lead.fabricBufferDays) };
}

export { dayInfo };
