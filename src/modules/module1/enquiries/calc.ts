// MODULE 1 / FEATURE 1 - size x colour breakdown rules (pure maths).
export type BreakdownCell = { colour: string; size: string; quantity: number };

/** Sum of every cell of the size x colour matrix. */
export function breakdownTotal(cells: BreakdownCell[]): number {
  return cells.reduce((s, c) => s + (Number.isFinite(c.quantity) ? c.quantity : 0), 0);
}

/** Positive = still to allocate, negative = over-allocated, 0 = reconciled. */
export function breakdownGap(orderQty: number, cells: BreakdownCell[]): number {
  return orderQty - breakdownTotal(cells);
}

/** Split a total across n cells as evenly as possible; the remainder goes to the first cells. */
export function distributeEvenly(total: number, n: number): number[] {
  if (n <= 0) return [];
  const base = Math.floor(total / n);
  const rem = total - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < rem ? 1 : 0));
}
