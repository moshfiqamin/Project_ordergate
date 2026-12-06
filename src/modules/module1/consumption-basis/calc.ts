// MODULE 1 / FEATURE 4 - material requirement maths (pure).
export type FabricUnit = "PER_PIECE" | "PER_DOZEN";

/** Normalise "per dozen" consumption to per piece. */
export function fabricPerPiece(unit: FabricUnit, consumption: number): number {
  return unit === "PER_DOZEN" ? consumption / 12 : consumption;
}

/** Quantity x per-piece usage, grossed up by the allowed wastage percentage. */
export function withWastage(perPiece: number, quantity: number, wastagePct: number): number {
  return Math.round(perPiece * quantity * (1 + wastagePct / 100) * 100) / 100;
}
