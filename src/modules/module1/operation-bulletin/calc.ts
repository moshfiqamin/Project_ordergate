// MODULE 1 / FEATURE 3 - bulletin totals (pure maths).
export type BulletinLine = { smv: number };

/** Total standard minute value per piece = sum of the operation SMVs. */
export function totalSmv(lines: BulletinLine[]): number {
  return round4(lines.reduce((s, l) => s + l.smv, 0));
}

/** Total production minutes for the whole enquiry = SMV per piece x quantity. */
export function totalMinutes(smvPerPiece: number, quantity: number): number {
  return Math.round(smvPerPiece * quantity * 100) / 100;
}

const round4 = (n: number) => Math.round(n * 10000) / 10000;
