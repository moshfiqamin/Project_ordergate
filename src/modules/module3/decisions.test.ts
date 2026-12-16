import { describe, expect, it } from "vitest";
import { decideVerdict } from "./verdict/calc";
import { quoteTerms } from "./quotation/terms";
import { orderEconomics } from "./variance/calc";
import { toCsv } from "./reports/csv";
import { fxMoved, holdExpiring, unanswered } from "./alerts/calc";

const base = { floorUsd: 2, targetUsd: 3, lossMaking: false, feasible: true, constraint: "NONE", why: "", revisedShipDate: null as string | null };

describe("verdict rules", () => {
  it("accepts when price and date both pass, including target exactly at the floor", () => {
    expect(decideVerdict(base).outcome).toBe("ACCEPT");
    expect(decideVerdict({ ...base, targetUsd: 2 }).outcome).toBe("ACCEPT");
  });
  it("counters the price when only the price fails", () => {
    const d = decideVerdict({ ...base, targetUsd: 1, lossMaking: true });
    expect([d.outcome, d.constraint, d.counterPriceUsd]).toEqual(["COUNTER_PRICE", "LOSS_MAKING", 2]);
  });
  it("counters the date when only the date fails", () => {
    const d = decideVerdict({ ...base, feasible: false, constraint: "CAPACITY", revisedShipDate: "2027-06-01" });
    expect([d.outcome, d.constraint, d.counterShipDate]).toEqual(["COUNTER_DATE", "CAPACITY", "2027-06-01"]);
  });
  it("declines when both fail, when no date works, or when no line can make it", () => {
    expect(decideVerdict({ ...base, targetUsd: 1, feasible: false, constraint: "CAPACITY" }).constraint).toBe("PRICE_AND_DATE");
    expect(decideVerdict({ ...base, feasible: false, constraint: "CAPACITY" }).outcome).toBe("DECLINE");
    expect(decideVerdict({ ...base, feasible: false, constraint: "NO_LINES" }).outcome).toBe("DECLINE");
  });
});

describe("what may be quoted", () => {
  const v = { outcome: "COUNTER_PRICE" as const, floorUsd: 2, targetUsd: 1.5, shipmentDate: new Date("2027-05-01"), counterShipDate: null, assumptions: { feasible: true, revisedShipDate: null } };
  it("never goes below the floor without an override", () => {
    expect(quoteTerms(v, undefined)).toMatchObject({ ok: true, minPrice: 2, defaultPrice: 2 });
    expect(quoteTerms(v, { toOutcome: "ACCEPT", approvedPriceUsd: 1.5 })).toMatchObject({ ok: true, minPrice: 1.5, defaultPrice: 1.5 });
  });
  it("blocks a decline, and an override cannot create capacity", () => {
    expect(quoteTerms({ ...v, outcome: "DECLINE" }, undefined).ok).toBe(false);
    expect(quoteTerms({ ...v, outcome: "DECLINE", assumptions: { feasible: false, revisedShipDate: null } }, { toOutcome: "ACCEPT", approvedPriceUsd: 3 }).ok).toBe(false);
  });
});

describe("variance economics", () => {
  it("splits the profit change into causes that add up", () => {
    const e = orderEconomics({ priceUsd: 1.5, floorUsd: 2, commissionPct: 5, usdBdt: 120, materialBdt: 150, conversionBdt: 40, rows: [{ lineCode: "LN-01", minutes: 100, assumedSmv: 10, actualSmv: 11, assumedEff: 60, actualEff: 50 }] });
    const baselineAtFloor = 2 * 0.95 - (150 + 40) / 120;
    expect(e.actualProfit).toBeCloseTo(baselineAtFloor + e.effects.override + e.effects.smv + e.effects.efficiency, 8);
    expect(e.effects.smv).toBeLessThan(0);
    expect(e.effects.efficiency).toBeLessThan(0);
  });
});

describe("export and alert rules", () => {
  it("quotes CSV cells and neutralises formulas without touching negative numbers", () => {
    expect(toCsv([["=1+1", 'a,"b"', -5]])).toBe(`'=1+1,"a,""b""",-5`);
  });
  it("judges hold expiry, silence and rate movement", () => {
    const now = new Date("2027-01-10T00:00:00Z");
    expect(holdExpiring(new Date("2027-01-11"), now, 2)).toBe(true);
    expect(holdExpiring(new Date("2027-01-09"), now, 2)).toBe(false);
    expect(unanswered(new Date("2027-01-01"), now, 3)).toBe(true);
    expect(fxMoved(120, 123, 2)).toBe(true);
    expect(fxMoved(120, 121, 2)).toBe(false);
  });
});
