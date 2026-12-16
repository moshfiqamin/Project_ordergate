// "Produce the Feasibility and Price Verdict": pure decision rules.
import { addDays, parseDay, toISODay } from "@/lib/dates";
import { backwardSchedule, type FeasibilityInput } from "@/modules/module2/feasibility-check/calc";

export type Outcome = "ACCEPT" | "DECLINE" | "COUNTER_DATE" | "COUNTER_PRICE";
export const OUTCOME_LABEL: Record<Outcome, string> = { ACCEPT: "Accept", DECLINE: "Decline", COUNTER_DATE: "Counter with a revised date", COUNTER_PRICE: "Counter with a revised price" };
export const CONSTRAINT_LABEL: Record<string, string> = {
  NONE: "No constraint", PRICE_BELOW_FLOOR: "Target price is below the price floor", LOSS_MAKING: "Target price is below cost",
  PRICE_AND_DATE: "Both the price and the shipment date fail", CAPACITY: "Not enough free line capacity",
  FABRIC_LEAD_TIME: "Fabric lead time", SHIP_DATE_TOO_SOON: "Shipment date is too close", NO_LINES: "No line can run this garment",
};
export const SEARCH_DAYS = 180;

/** Money compare at 4 decimals, so floating-point noise never flips a verdict. */
export const atLeast = (a: number, b: number) => Math.round(a * 1e4) >= Math.round(b * 1e4);

/** Earliest shipment date after the requested one (and after today) that is feasible, or null. */
export function findFeasibleShipDate(input: FeasibilityInput, maxDays = SEARCH_DAYS): string | null {
  const base = input.shipmentDate > input.today ? input.shipmentDate : input.today;
  for (let i = 1; i <= maxDays; i++) {
    const shipmentDate = addDays(base, i);
    if (backwardSchedule({ ...input, shipmentDate }).feasible) return toISODay(shipmentDate);
  }
  return null;
}

export function decideVerdict(i: { floorUsd: number; targetUsd: number; lossMaking: boolean; feasible: boolean; constraint: string; why: string; revisedShipDate: string | null }) {
  const priceOk = atLeast(i.targetUsd, i.floorUsd);
  const price = `Target $${i.targetUsd.toFixed(4)} against a floor of $${i.floorUsd.toFixed(4)}`;
  const out = (outcome: Outcome, constraint: string, headline: string, counterPriceUsd: number | null = null, counterShipDate: string | null = null) => ({ outcome, constraint, headline, counterPriceUsd, counterShipDate });
  if (i.constraint === "NO_LINES") return out("DECLINE", "NO_LINES", i.why);
  if (i.feasible && priceOk) return out("ACCEPT", "NONE", `${price}, and the shipment date can be met.`);
  if (i.feasible) return out("COUNTER_PRICE", i.lossMaking ? "LOSS_MAKING" : "PRICE_BELOW_FLOOR", `${price}. The date can be met, so counter with the floor price.`, i.floorUsd);
  if (!priceOk) return out("DECLINE", "PRICE_AND_DATE", `${price}, and the date fails as well. ${i.why}`);
  if (!i.revisedShipDate) return out("DECLINE", i.constraint, `No feasible shipment date within ${SEARCH_DAYS} days. ${i.why}`);
  return out("COUNTER_DATE", i.constraint, `${price}, but the date fails. ${i.why} The earliest feasible date is ${parseDay(i.revisedShipDate) ? i.revisedShipDate : "-"}.`, null, i.revisedShipDate);
}
