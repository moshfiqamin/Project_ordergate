// Pure alert conditions.
export const daysBetween = (from: Date, to: Date) => (to.getTime() - from.getTime()) / 86_400_000;
export const holdExpiring = (validUntil: Date, now: Date, warningDays: number) => validUntil > now && daysBetween(now, validUntil) <= warningDays;
export const unanswered = (createdAt: Date, now: Date, days: number) => daysBetween(createdAt, now) >= days;
export const fxMovePct = (quoted: number, current: number) => (quoted > 0 ? ((current - quoted) / quoted) * 100 : 0);
export const fxMoved = (quoted: number, current: number, thresholdPct: number) => Math.abs(fxMovePct(quoted, current)) > thresholdPct;
