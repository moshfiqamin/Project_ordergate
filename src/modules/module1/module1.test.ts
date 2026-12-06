import { describe, it, expect } from "vitest";
import { breakdownGap, breakdownTotal, distributeEvenly } from "./enquiries/calc";
import { totalMinutes, totalSmv } from "./operation-bulletin/calc";
import { fabricPerPiece, withWastage } from "./consumption-basis/calc";

describe("enquiry breakdown", () => {
  const cells = [{ colour: "White", size: "S", quantity: 100 }, { colour: "White", size: "M", quantity: 200 }];
  it("sums and reports the gap", () => {
    expect(breakdownTotal(cells)).toBe(300);
    expect(breakdownGap(500, cells)).toBe(200);
    expect(breakdownGap(300, cells)).toBe(0);
  });
  it("distributes evenly with remainder", () => expect(distributeEvenly(10, 3)).toEqual([4, 3, 3]));
});
describe("bulletin", () => {
  it("totals SMV per piece and minutes for the order", () => {
    const smv = totalSmv([{ smv: 1.95 }, { smv: 1.4 }, { smv: 0.95 }]);
    expect(smv).toBe(4.3);
    expect(totalMinutes(smv, 40000)).toBe(172000);
  });
});
describe("consumption", () => {
  it("per dozen -> per piece and wastage", () => {
    expect(fabricPerPiece("PER_DOZEN", 3.6)).toBeCloseTo(0.3);
    expect(withWastage(0.3, 1000, 5)).toBe(315);
  });
});
