// Unit tests for Module 3 (features 1 and 2) pure maths. Run: npm test
import { describe, it, expect } from "vitest";
import { pickRateCard, pctProblem } from "./cost-rate-cards/calc";
import { computeFloor, ceilDp, roundDp, missingPrices, stableStringify, type FloorInput } from "./price-floor/calc";
import { parseFxPayload, isFxStale, FX_STALE_AFTER_HOURS } from "./price-floor/fx-calc";

const base: FloorInput = {
  smv: 10, fabricPerPiece: 1, wastagePct: 10, fabricPrice: 100, fabricCurrency: "BDT",
  trims: [{ name: "Button", perPiece: 4, price: 2, currency: "BDT" }],
  costMinuteRate: 5, overheadRatePerMin: 1, commissionPct: 5, minMarginPct: 15,
  freightPerPc: 6, freightCurrency: "BDT", usdBdt: 120, targetPriceUsd: 3,
};

describe("rate card lookup (feature 1)", () => {
  const cards = [{ effectiveFrom: "2026-01-01" }, { effectiveFrom: "2026-07-01" }, { effectiveFrom: "2027-01-01" }];
  it("takes the card on the effective date itself", () => expect(pickRateCard(cards, "2026-07-01")?.effectiveFrom).toBe("2026-07-01"));
  it("takes the earlier card the day before a new one starts", () => expect(pickRateCard(cards, "2026-06-30")?.effectiveFrom).toBe("2026-01-01"));
  it("uses the newest card long after it started", () => expect(pickRateCard(cards, "2030-01-01")?.effectiveFrom).toBe("2027-01-01"));
  it("returns null before the first card", () => expect(pickRateCard(cards, "2025-12-31")).toBeNull());
  it("does not depend on input order", () => expect(pickRateCard([...cards].reverse(), "2026-08-01")?.effectiveFrom).toBe("2026-07-01"));
  it("rejects commission plus margin of 100% or more", () => {
    expect(pctProblem(5, 15)).toBeNull();
    expect(pctProblem(60, 40)).not.toBeNull();
    expect(pctProblem(-1, 10)).not.toBeNull();
  });
});

describe("price floor maths (feature 2)", () => {
  it("builds each cost line and grosses up for commission and margin", () => {
    const r = computeFloor(base);
    // fabric 1 x 1.1 x 100 = 110 ; trims 4 x 1.1 x 2 = 8.8 ; making 50 ; overhead 10 ; freight 6
    expect(r.lines.find((l) => l.key === "fabric")!.bdt).toBe(110);
    expect(r.lines.find((l) => l.key === "trims")!.bdt).toBe(8.8);
    expect(r.costBdt).toBe(184.8);
    // floor = 184.8 / (1 - 0.20) = 231 BDT = 1.925 USD -> rounds UP to 1.925
    expect(r.floorBdt).toBe(231);
    expect(r.floorUsd).toBe(1.925);
  });
  it("converts USD-priced inputs by multiplying and BDT totals back by dividing", () => {
    const r = computeFloor({ ...base, fabricPrice: 1, fabricCurrency: "USD", trims: [], freightPerPc: 0, smv: 0 });
    expect(r.lines.find((l) => l.key === "fabric")!.bdt).toBe(132); // 1 x 1.1 x $1 x 120
    expect(r.lines.find((l) => l.key === "fabric")!.usd).toBe(1.1);
  });
  it("rounds the USD floor UP so it is never below cost", () => {
    expect(ceilDp(1.23451)).toBe(1.2346);
    expect(ceilDp(0.1234)).toBe(0.1234);
    expect(roundDp(1.00005)).toBe(1.0001);
    const r = computeFloor({ ...base, usdBdt: 121.37 });
    expect(r.floorUsd * 121.37).toBeGreaterThanOrEqual(r.floorBdt - 1e-6);
  });
  it("applies trim wastage and the freight currency", () => {
    const r = computeFloor({ ...base, wastagePct: 0, freightPerPc: 0.05, freightCurrency: "USD" });
    expect(r.lines.find((l) => l.key === "trims")!.bdt).toBe(8);
    expect(r.lines.find((l) => l.key === "freight")!.bdt).toBe(6); // 0.05 USD x 120
  });
  it("classifies the buyer target against the floor", () => {
    expect(computeFloor({ ...base, targetPriceUsd: 2.5 }).status).toBe("ABOVE_FLOOR");
    expect(computeFloor({ ...base, targetPriceUsd: 1.7 }).status).toBe("BELOW_FLOOR"); // profit, but under policy
    expect(computeFloor({ ...base, targetPriceUsd: 1.0 }).status).toBe("LOSS_MAKING");
    expect(computeFloor({ ...base, targetPriceUsd: 1.925 }).status).toBe("ABOVE_FLOOR"); // exactly on the floor
  });
  it("refuses an impossible gross-up or a bad rate", () => {
    expect(() => computeFloor({ ...base, commissionPct: 60, minMarginPct: 40 })).toThrow();
    expect(() => computeFloor({ ...base, usdBdt: 0 })).toThrow();
  });
  it("a missing price blocks the calculation and is named, never counted as zero", () => {
    expect(missingPrices({ fabricPrice: null, trims: [{ name: "Button", price: null }, { name: "Label", price: 1 }] })).toEqual(["fabric price", "trim price: Button"]);
    expect(missingPrices({ fabricPrice: 0, trims: [] })).toEqual([]); // an explicit zero is a real price
  });
  it("hashes the same inputs identically whatever the key order", () => {
    expect(stableStringify({ a: 1, b: [2, { d: 4, c: 3 }] })).toBe(stableStringify({ b: [2, { c: 3, d: 4 }], a: 1 }));
  });
});

describe("exchange rate rules (feature 2)", () => {
  const ok = { result: "success", time_last_update_unix: 1_790_000_000, rates: { BDT: 122.5 } };
  it("accepts a good provider response", () => {
    const p = parseFxPayload(ok)!;
    expect(p.rate).toBe(122.5);
    expect(p.sourceUpdatedAt.getTime()).toBe(1_790_000_000_000);
  });
  it("rejects malformed, failed, missing and out-of-range responses", () => {
    expect(parseFxPayload(null)).toBeNull();
    expect(parseFxPayload({ ...ok, result: "error" })).toBeNull();
    expect(parseFxPayload({ ...ok, rates: {} })).toBeNull();
    expect(parseFxPayload({ ...ok, rates: { BDT: "122" } })).toBeNull();
    expect(parseFxPayload({ ...ok, rates: { BDT: 1.2 } })).toBeNull();
    expect(parseFxPayload({ ...ok, rates: { BDT: 9999 } })).toBeNull();
    expect(parseFxPayload({ ...ok, time_last_update_unix: 0 })).toBeNull();
  });
  it("marks stale on a failed fetch or on old provider data, fresh otherwise", () => {
    const now = new Date("2026-12-09T12:00:00Z");
    const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000);
    expect(isFxStale({ fetchFailed: true, sourceUpdatedAt: hoursAgo(1), now })).toBe(true);
    expect(isFxStale({ fetchFailed: false, sourceUpdatedAt: hoursAgo(30), now })).toBe(false);
    expect(isFxStale({ fetchFailed: false, sourceUpdatedAt: hoursAgo(FX_STALE_AFTER_HOURS + 1), now })).toBe(true);
  });
});
