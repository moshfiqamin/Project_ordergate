// "Post-Commitment Variance Review": pure maths. Lower efficiency or a higher SMV means more paid
// minutes per piece, so making + overhead cost scales by (actual SMV / assumed SMV) x (assumed eff / actual eff).
export type LineActual = { lineCode: string; minutes: number; assumedSmv: number; actualSmv: number; assumedEff: number; actualEff: number };

export const pctDiff = (actual: number, assumed: number) => (assumed ? ((actual - assumed) / assumed) * 100 : 0);

const weighted = (rows: LineActual[], f: (r: LineActual) => number) => {
  const total = rows.reduce((s, r) => s + r.minutes, 0);
  return total ? rows.reduce((s, r) => s + f(r) * r.minutes, 0) / total : 0;
};

export function styleVariance(rows: LineActual[]) {
  return {
    assumedSmv: weighted(rows, (r) => r.assumedSmv), actualSmv: weighted(rows, (r) => r.actualSmv),
    assumedEff: weighted(rows, (r) => r.assumedEff), actualEff: weighted(rows, (r) => r.actualEff),
    /** how much more sewing time per piece was really used than assumed (1 = as planned) */
    timeFactor: weighted(rows, (r) => (r.actualSmv / r.assumedSmv) * (r.assumedEff / r.actualEff)),
    smvFactor: weighted(rows, (r) => r.actualSmv / r.assumedSmv),
  };
}

/** Profit per piece (USD) with the causes of any erosion, in a fixed order so the parts add up. */
export function orderEconomics(i: { priceUsd: number; floorUsd: number; commissionPct: number; usdBdt: number; materialBdt: number; conversionBdt: number; rows: LineActual[] }) {
  const v = styleVariance(i.rows);
  const keep = 1 - i.commissionPct / 100;
  const cost = (conversion: number) => (i.materialBdt + conversion) / i.usdBdt;
  const planned = i.priceUsd * keep - cost(i.conversionBdt);
  const actual = i.priceUsd * keep - cost(i.conversionBdt * v.timeFactor);
  const effects = {
    override: i.priceUsd < i.floorUsd ? (i.priceUsd - i.floorUsd) * keep : 0,
    smv: cost(i.conversionBdt) - cost(i.conversionBdt * v.smvFactor),
    efficiency: cost(i.conversionBdt * v.smvFactor) - cost(i.conversionBdt * v.timeFactor),
  };
  return { plannedProfit: planned, actualProfit: actual, lossMaking: actual < 0, effects, variance: v };
}
