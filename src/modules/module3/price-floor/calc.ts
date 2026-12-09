// =============================================================================
// MODULE 3 / FEATURE 2 - the price-floor maths (pure; no database, no network).
//
//   materials  = fabric/pc x (1 + wastage) x fabric price  +  sum(trim/pc x (1 + wastage) x trim price)
//   making     = SMV x cost-minute rate          (BDT)
//   overhead   = SMV x overhead rate per minute  (BDT)
//   freight    = freight per piece               (BDT or USD, converted)
//   cost       = materials + making + overhead + freight
//   floor      = cost / (1 - commission% - minimum margin%)     <- both % are of the selling price
//
// Everything is worked in BDT without rounding, converted to USD ONCE at the end, and the USD floor is
// rounded UP to 4 decimals so a rounded floor can never sit below cost. Prices recorded in USD are
// converted to BDT with the same rate (multiply); BDT to USD divides.
// =============================================================================

export type Currency = "BDT" | "USD";

/** Which stored/fetched rate was used and whether it should be trusted as "live". */
export type FxUsed = { rate: number; stale: boolean };

export type FloorInput = {
  smv: number; // minutes per piece, from the bulletin
  fabricPerPiece: number; // metres/kg per piece BEFORE wastage (as stored by the consumption basis)
  wastagePct: number;
  fabricPrice: number;
  fabricCurrency: Currency;
  trims: { name: string; perPiece: number; price: number; currency: Currency }[];
  costMinuteRate: number;
  overheadRatePerMin: number;
  commissionPct: number;
  minMarginPct: number;
  freightPerPc: number;
  freightCurrency: Currency;
  usdBdt: number; // 1 USD = this many BDT
  targetPriceUsd: number;
};

export type PriceStatus = "ABOVE_FLOOR" | "BELOW_FLOOR" | "LOSS_MAKING";

export type CostLine = { key: string; label: string; bdt: number; usd: number };

export type FloorResult = {
  lines: CostLine[]; // fabric, trims, making, overhead, freight, cost subtotal, commission, margin, floor
  costBdt: number;
  floorBdt: number;
  floorUsd: number; // rounded up, 4 dp
  targetUsd: number;
  marginAtTargetPct: number; // profit after cost and commission, as % of the target price
  status: PriceStatus;
};

/** Round half up to `dp` decimals, ignoring floating-point noise (1.00005 stays 1.0001). */
export const roundDp = (x: number, dp = 4): number => {
  const f = 10 ** dp;
  return Math.round(Number((x * f).toFixed(6))) / f;
};

/** Round UP to `dp` decimals, ignoring floating-point noise (0.123400000001 stays 0.1234). */
export const ceilDp = (x: number, dp = 4): number => {
  const f = 10 ** dp;
  return Math.ceil(Number((x * f).toFixed(6))) / f;
};

/** Convert an amount to BDT. USD x rate; BDT unchanged. */
export const toBdt = (amount: number, cur: Currency, usdBdt: number): number => (cur === "USD" ? amount * usdBdt : amount);

export function computeFloor(i: FloorInput): FloorResult {
  if (!(i.usdBdt > 0)) throw new Error("The exchange rate must be above zero.");
  if (i.commissionPct < 0 || i.minMarginPct < 0 || i.commissionPct + i.minMarginPct >= 100) {
    throw new Error("Commission plus minimum margin must be below 100% of the price.");
  }
  const gross = 1 + i.wastagePct / 100;

  const fabricBdt = toBdt(i.fabricPerPiece * gross * i.fabricPrice, i.fabricCurrency, i.usdBdt);
  const trimsBdt = i.trims.reduce((s, t) => s + toBdt(t.perPiece * gross * t.price, t.currency, i.usdBdt), 0);
  const makingBdt = i.smv * i.costMinuteRate;
  const overheadBdt = i.smv * i.overheadRatePerMin;
  const freightBdt = toBdt(i.freightPerPc, i.freightCurrency, i.usdBdt);

  const costBdt = fabricBdt + trimsBdt + makingBdt + overheadBdt + freightBdt;
  const divisor = 1 - (i.commissionPct + i.minMarginPct) / 100;
  const floorBdt = costBdt / divisor;
  const floorUsd = ceilDp(floorBdt / i.usdBdt);

  const usd = (bdt: number) => roundDp(bdt / i.usdBdt);
  const lines: CostLine[] = [
    { key: "fabric", label: "Fabric", bdt: roundDp(fabricBdt), usd: usd(fabricBdt) },
    { key: "trims", label: "Trims and accessories", bdt: roundDp(trimsBdt), usd: usd(trimsBdt) },
    { key: "making", label: "Cost of making (SMV x minute rate)", bdt: roundDp(makingBdt), usd: usd(makingBdt) },
    { key: "overhead", label: "Factory overhead", bdt: roundDp(overheadBdt), usd: usd(overheadBdt) },
    { key: "freight", label: "Freight", bdt: roundDp(freightBdt), usd: usd(freightBdt) },
    { key: "cost", label: "Cost before commission and margin", bdt: roundDp(costBdt), usd: usd(costBdt) },
    { key: "commission", label: `Commission (${i.commissionPct}% of price)`, bdt: roundDp(floorBdt * (i.commissionPct / 100)), usd: usd(floorBdt * (i.commissionPct / 100)) },
    { key: "margin", label: `Minimum margin (${i.minMarginPct}% of price)`, bdt: roundDp(floorBdt * (i.minMarginPct / 100)), usd: usd(floorBdt * (i.minMarginPct / 100)) },
    { key: "floor", label: "Price floor", bdt: roundDp(floorBdt), usd: floorUsd },
  ];

  // How the buyer's target looks against our cost: profit after cost and commission, % of the target price.
  const targetUsd = roundDp(i.targetPriceUsd);
  const costUsd = costBdt / i.usdBdt;
  const marginAtTargetPct = targetUsd > 0 ? roundDp(((targetUsd - costUsd - targetUsd * (i.commissionPct / 100)) / targetUsd) * 100, 2) : -100;
  const status: PriceStatus = targetUsd >= floorUsd ? "ABOVE_FLOOR" : marginAtTargetPct >= 0 ? "BELOW_FLOOR" : "LOSS_MAKING";

  return { lines, costBdt: roundDp(costBdt), floorBdt: roundDp(floorBdt), floorUsd, targetUsd, marginAtTargetPct, status };
}

/** Stable text for hashing: same inputs always give the same string, whatever the key order. */
export function stableStringify(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(v);
}

/** Names of required prices that are missing. A missing price must BLOCK the calculation, never count as zero. */
export function missingPrices(a: { fabricPrice: number | null; trims: { name: string; price: number | null }[] }): string[] {
  const out: string[] = [];
  if (a.fabricPrice === null) out.push("fabric price");
  for (const t of a.trims) if (t.price === null) out.push(`trim price: ${t.name}`);
  return out;
}
