import "server-only";
// MODULE 3 / FEATURE 1 - read side: every rate card, newest first, and which one is in force today.
import { prisma } from "@/lib/prisma";
import { toISODay, today } from "@/lib/dates";
import { pickRateCard, type RateCard } from "./calc";

export type RateCardView = RateCard & { note: string | null; createdByName: string; createdAt: string; inUse: number };

const toCard = (c: { id: string; effectiveFrom: Date; costMinuteRate: unknown; overheadRatePerMin: unknown; commissionPct: unknown; freightPerPc: unknown; freightCurrency: string; minMarginPct: unknown }): RateCard => ({
  id: c.id, effectiveFrom: toISODay(c.effectiveFrom), costMinuteRate: Number(c.costMinuteRate), overheadRatePerMin: Number(c.overheadRatePerMin),
  commissionPct: Number(c.commissionPct), freightPerPc: Number(c.freightPerPc), freightCurrency: c.freightCurrency as "BDT" | "USD", minMarginPct: Number(c.minMarginPct),
});

/** All versions (newest first) plus the id of the card in force today (Asia/Dhaka day). */
export async function listRateCards(): Promise<{ cards: RateCardView[]; currentId: string | null }> {
  const rows = await prisma.costRateCard.findMany({ orderBy: { effectiveFrom: "desc" }, include: { _count: { select: { calcs: true } } } });
  const cards: RateCardView[] = rows.map((r) => ({ ...toCard(r), note: r.note, createdByName: r.createdByName, createdAt: r.createdAt.toISOString(), inUse: r._count.calcs }));
  return { cards, currentId: pickRateCard(cards, toISODay(today()))?.id ?? null };
}

/** The rate card in force on a given day (used by the price-floor calculation). */
export async function rateCardOn(asOf: string): Promise<RateCard | null> {
  const rows = await prisma.costRateCard.findMany({ where: { effectiveFrom: { lte: new Date(`${asOf}T00:00:00.000Z`) } }, orderBy: { effectiveFrom: "desc" }, take: 1 });
  return rows[0] ? toCard(rows[0]) : null;
}
