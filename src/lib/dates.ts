// =============================================================================
// Date helpers. All calendar days are handled as UTC-midnight Date objects so a day
// never shifts because of the server's or browser's time zone. Postgres columns that
// hold days use @db.Date for the same reason.
// =============================================================================

const DAY_MS = 86_400_000;

/** "2027-03-08" -> Date at 00:00 UTC. Returns null when the text is not a real date. */
export function parseDay(text: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const d = new Date(`${text}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) || toISODay(d) !== text ? null : d;
}

/** Date -> "2027-03-08" (UTC). */
export function toISODay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Today as a UTC-midnight Date. The optional override lets tests inject a fixed "today". */
export function today(override?: string): Date {
  if (override) return parseDay(override)!;
  // The factory is in Bangladesh, so "today" is the Asia/Dhaka calendar day regardless of
  // the server's own time zone. en-CA formats as YYYY-MM-DD.
  const iso = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
  return parseDay(iso)!;
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getTime() + n * DAY_MS);
}

export function diffDays(a: Date, b: Date): number {
  return Math.round((a.getTime() - b.getTime()) / DAY_MS);
}

/** Every day from `from` to `to`, inclusive. */
export function eachDay(from: Date, to: Date): Date[] {
  const out: Date[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/**
 * The Bangladesh factory week runs Saturday -> Friday (Friday is the weekly off day).
 * Returns the Saturday that starts the week containing `d`.
 */
export function weekStartSat(d: Date): Date {
  const dow = d.getUTCDay(); // 0 Sun .. 6 Sat
  const back = (dow + 1) % 7; // Sat -> 0, Sun -> 1, ... Fri -> 6
  return addDays(d, -back);
}

export const fmtDay = (d: Date | string) =>
  new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

/** Timestamps (created/expires) shown in the factory's own time zone, not UTC. */
export const fmtDayDhaka = (d: Date | string) =>
  new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Dhaka" });

export const fmtShort = (d: Date | string) =>
  new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export const DOW_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
