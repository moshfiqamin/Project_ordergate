// MODULE 3 / FEATURE 1 - rate card rules (pure, no database, no "server-only" so tests and UI can use it).

export type RateCard = {
  id: string;
  effectiveFrom: string; // "YYYY-MM-DD"
  costMinuteRate: number; // BDT per standard minute
  overheadRatePerMin: number; // BDT per standard minute
  commissionPct: number; // % of FOB price
  freightPerPc: number;
  freightCurrency: "BDT" | "USD";
  minMarginPct: number; // % of FOB price
};

/**
 * The card in force on `asOf` is the one with the LATEST effectiveFrom that is on or before that day.
 * Returns null when the day is before the first card (the caller must stop with a clear message).
 * ISO "YYYY-MM-DD" strings compare correctly as plain text, so no time-zone maths is needed here.
 */
export function pickRateCard<T extends { effectiveFrom: string }>(cards: T[], asOf: string): T | null {
  let best: T | null = null;
  for (const c of cards) {
    if (c.effectiveFrom <= asOf && (best === null || c.effectiveFrom > best.effectiveFrom)) best = c;
  }
  return best;
}

/**
 * Commission and margin are both a percentage of the selling price, so the floor is
 * cost / (1 - commission% - margin%). The two must stay below 100% together; otherwise the
 * formula divides by zero or goes negative. The same rule is enforced again by a DB CHECK.
 */
export function pctProblem(commissionPct: number, minMarginPct: number): string | null {
  if (commissionPct < 0 || minMarginPct < 0) return "Percentages cannot be negative.";
  if (commissionPct + minMarginPct >= 100) return "Commission plus minimum margin must be below 100% of the price.";
  return null;
}
