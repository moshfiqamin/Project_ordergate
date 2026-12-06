// Unit tests for module 2 pure maths. Run: npm test
import { describe, it, expect } from "vitest";
import { dailyCapacity, efficiencyOn } from "./production-lines/calc";
import { dayInfo, lineWeeks, type CalendarCtx, type LineInput } from "./capacity-calendar/calc";
import { backwardSchedule, allocKey } from "./feasibility-check/calc";
import { parseDay } from "@/lib/dates";

const D = (s: string) => parseDay(s)!;
const line = (over: Partial<LineInput> = {}): LineInput => ({
  id: "L1", code: "LN-01", name: "Line 1", operators: 48, hours: 10, categories: ["Knit top"], active: true,
  revisions: [{ from: "2026-01-01", pct: 62 }], ...over,
});
const ctx: CalendarCtx = {
  weeklyOff: [5],
  exceptions: [
    { type: "EID_SHUTDOWN", start: "2027-03-08", end: "2027-03-11", lineId: null, extraHours: null },
    { type: "COMPENSATING_DAY", start: "2027-03-19", end: "2027-03-19", lineId: null, extraHours: null },
    { type: "MAINTENANCE", start: "2027-03-23", end: "2027-03-23", lineId: "L1", extraHours: null },
    { type: "OVERTIME", start: "2027-03-24", end: "2027-03-24", lineId: null, extraHours: 2 },
  ],
};
const lead = { bookingDays: 2, packingDays: 2, finishingDays: 3, cuttingDays: 2, fabricBufferDays: 3 };

describe("production line capacity", () => {
  it("48 operators x 10 h x 60 x 62% = 17,856 (figma example)", () => expect(dailyCapacity(48, 10, 62)).toBe(17856));
  it("uses the efficiency in force on the day", () => {
    const revs = [{ from: "2026-06-01", pct: 57 }, { from: "2026-11-01", pct: 62 }];
    expect(efficiencyOn(revs, "2026-10-31")).toBe(57);
    expect(efficiencyOn(revs, "2026-11-01")).toBe(62);
  });
});

describe("working-day calendar", () => {
  it("Friday is off, Eid blocks, comp day works, maintenance blocks one line, overtime adds hours", () => {
    expect(dayInfo(ctx, D("2027-03-05")).tag).toBe("weekly_off"); // Fri
    expect(dayInfo(ctx, D("2027-03-09")).tag).toBe("eid");
    expect(dayInfo(ctx, D("2027-03-19")).works).toBe(true); // Fri but compensating
    expect(dayInfo(ctx, D("2027-03-23"), "L1").works).toBe(false);
    expect(dayInfo(ctx, D("2027-03-23"), "L2").works).toBe(true);
    expect(dayInfo(ctx, D("2027-03-24")).extraHours).toBe(2);
  });
  it("counts working days per week (Sat-Fri) around Eid", () => {
    const wk = lineWeeks(line(), ctx, D("2027-03-06"), D("2027-03-12"));
    expect(wk[0].days).toBe(2); // Sat 6, Sun 7 run; Mon-Thu Eid; Fri off
  });
});

describe("backward schedule", () => {
  const base = { today: D("2026-12-07"), supplierLeadDays: 21, lead, lines: [line()], ctx, allocated: new Map<string, number>() };
  it("is feasible with a small order and a far ship date", () => {
    const r = backwardSchedule({ ...base, shipmentDate: D("2027-05-30"), requiredMinutes: 100_000 });
    expect(r.feasible).toBe(true);
    expect(r.latestStart).toBeTruthy();
  });
  it("capacity closes the window for a huge order", () => {
    const r = backwardSchedule({ ...base, shipmentDate: D("2027-02-20"), requiredMinutes: 5_000_000 });
    expect(r.constraint).toBe("CAPACITY");
    expect(r.shortfallMinutes).toBeGreaterThan(0);
  });
  it("fabric lead time closes the window when ship date is near", () => {
    const r = backwardSchedule({ ...base, shipmentDate: D("2027-01-05"), requiredMinutes: 1000, supplierLeadDays: 40 });
    expect(r.feasible).toBe(false);
    expect(["FABRIC_LEAD_TIME", "SHIP_DATE_TOO_SOON"]).toContain(r.constraint);
  });
  it("already-held minutes reduce free capacity", () => {
    const free = backwardSchedule({ ...base, shipmentDate: D("2027-02-20"), requiredMinutes: 300_000 });
    const held = new Map<string, number>();
    for (const w of free.weeks) held.set(allocKey(w.lineId, w.weekStart), w.availableMinutes); // fully booked
    const r = backwardSchedule({ ...base, shipmentDate: D("2027-02-20"), requiredMinutes: 300_000, allocated: held });
    expect(r.feasible).toBe(false);
    expect(r.constraint).toBe("CAPACITY");
  });
});
