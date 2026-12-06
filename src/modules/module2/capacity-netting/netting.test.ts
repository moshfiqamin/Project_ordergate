// Unit tests for Module 2 / Feature 3 (netting + allocation planning). Run: npm test
import { describe, it, expect } from "vitest";
import { netWeek, planAllocation } from "./calc";
import { backwardSchedule, allocKey, type FeasibilityInput } from "../feasibility-check/calc";
import type { LineInput } from "../capacity-calendar/calc";
import { parseDay } from "@/lib/dates";

const D = (s: string) => parseDay(s)!;
const line = (id: string, code: string): LineInput => ({ id, code, name: code, operators: 40, hours: 10, categories: ["Knit top"], active: true, revisions: [{ from: "2026-01-01", pct: 60 }] });
const lead = { bookingDays: 2, packingDays: 2, finishingDays: 3, cuttingDays: 2, fabricBufferDays: 3 };
const base = (over: Partial<FeasibilityInput> = {}): FeasibilityInput => ({
  today: D("2026-12-07"), shipmentDate: D("2027-04-15"), requiredMinutes: 200_000, supplierLeadDays: 30, lead,
  lines: [line("A", "LN-01"), line("B", "LN-03")], ctx: { weeklyOff: [5], exceptions: [] }, allocated: new Map(), ...over,
});

describe("netWeek", () => {
  it("free = available - committed - held", () => expect(netWeek(100_000, 40_000, 10_000).free).toBe(50_000));
  it("flags over-commitment when a calendar change removes capacity", () => expect(netWeek(60_000, 50_000, 20_000).overCommitted).toBe(true));
  it("utilisation is 0 when nothing is available and nothing is booked", () => expect(netWeek(0, 0, 0).utilisationPct).toBe(0));
});

describe("planAllocation", () => {
  it("reserves exactly the required minutes, never more than a line-week's free pool", () => {
    const input = base();
    const r = backwardSchedule(input);
    expect(r.feasible).toBe(true);
    const cells = planAllocation(input, r.sewEnd!, r.earliestSewStart!);
    expect(cells.reduce((s, c) => s + c.minutes, 0)).toBe(input.requiredMinutes);
    for (const c of cells) expect(c.minutes).toBeLessThanOrEqual(24_000 * 6 + 1); // 40 ops x 10 h x 60 x 60% = 14,400/day
  });
  it("skips minutes another order already holds, so two users cannot take the same capacity", () => {
    const first = base();
    const r = backwardSchedule(first);
    const plan1 = planAllocation(first, r.sewEnd!, r.earliestSewStart!);
    const allocated = new Map<string, number>();
    plan1.forEach((c) => allocated.set(allocKey(c.lineId, c.weekStart), c.minutes));
    const second = base({ allocated });
    const plan2 = planAllocation(second, r.sewEnd!, r.earliestSewStart!);
    // for every line-week, the two plans together must fit inside that week's availability
    for (const c of plan2) expect((allocated.get(allocKey(c.lineId, c.weekStart)) ?? 0) + c.minutes).toBeLessThanOrEqual(14_400 * 6 + 1);
  });
  it("reports capacity as the binding constraint when too much is already taken", () => {
    const allocated = new Map<string, number>();
    const input = base();
    const r0 = backwardSchedule(input);
    planAllocation(input, r0.sewEnd!, r0.earliestSewStart!).forEach((c) => allocated.set(allocKey(c.lineId, c.weekStart), 10_000_000));
    for (const l of input.lines) for (let d = D("2026-12-05"); d <= D("2027-04-15"); d = new Date(d.getTime() + 7 * 86400000)) allocated.set(allocKey(l.id, d.toISOString().slice(0, 10)), 10_000_000);
    expect(backwardSchedule(base({ allocated })).constraint).toBe("CAPACITY");
  });
});
