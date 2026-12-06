// =============================================================================
// MODULE 2 / FEATURE 1 - Production lines & efficiency profile: pure maths.
// No database here, so it is trivial to unit-test (see calc.test.ts).
// =============================================================================

export type EfficiencyPoint = { from: string; pct: number }; // from = ISO day "2026-11-01"

/**
 * Standard capacity of a line for ONE normal working day, in production minutes:
 *     operators x working hours x 60 x efficiency%
 * (this is the formula given in the requirement). Rounded to whole minutes.
 */
export function dailyCapacity(operators: number, hoursPerDay: number, efficiencyPct: number): number {
  return Math.round((operators * hoursPerDay * 60 * efficiencyPct) / 100);
}

/**
 * Which efficiency applied on a given day? The latest revision whose effective date is
 * on/before that day. Older days before the first revision use the first revision.
 * This is what makes earlier estimates reproducible.
 */
export function efficiencyOn(revisions: EfficiencyPoint[], isoDay: string): number {
  if (revisions.length === 0) return 0;
  const sorted = [...revisions].sort((a, b) => a.from.localeCompare(b.from));
  let pick = sorted[0];
  for (const r of sorted) if (r.from <= isoDay) pick = r;
  return pick.pct;
}
