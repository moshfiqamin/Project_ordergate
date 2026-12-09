"use server";
// =============================================================================
// MODULE 3 / FEATURE 1 - Maintain cost rate cards (commercial manager only; enforced here on the
// server). A rate card is NEVER edited: a change creates a new version with its own effective date,
// so a past quotation can be re-examined against the rates that applied when it was issued.
// Every new version is audited with the figures of the card it replaces.
// =============================================================================
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { toFailure, type ActionResult } from "@/lib/errors";
import { parseDay } from "@/lib/dates";
import { rateCardSchema } from "./schema";

export async function createRateCardAction(raw: unknown): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await requirePermission("ratecard.write");
    const v = rateCardSchema.parse(raw);
    const effectiveFrom = parseDay(v.effectiveFrom)!;
    const id = await prisma.$transaction(async (tx) => {
      // the card this one supersedes (the one in force on the new card's start day) - for the audit "before"
      const prev = await tx.costRateCard.findFirst({ where: { effectiveFrom: { lt: effectiveFrom } }, orderBy: { effectiveFrom: "desc" } });
      const card = await tx.costRateCard.create({
        data: {
          effectiveFrom, costMinuteRate: v.costMinuteRate, overheadRatePerMin: v.overheadRatePerMin, commissionPct: v.commissionPct,
          freightPerPc: v.freightPerPc, freightCurrency: v.freightCurrency, minMarginPct: v.minMarginPct, note: v.note || null,
          createdById: user.id, createdByName: user.name,
        },
      });
      await writeAudit(tx, user, {
        action: "ratecard.create", entity: "CostRateCard", entityId: card.id, reason: v.note || undefined,
        before: prev ? { effectiveFrom: prev.effectiveFrom.toISOString().slice(0, 10), costMinuteRate: Number(prev.costMinuteRate), overheadRatePerMin: Number(prev.overheadRatePerMin), commissionPct: Number(prev.commissionPct), freightPerPc: Number(prev.freightPerPc), minMarginPct: Number(prev.minMarginPct) } : undefined,
        after: { effectiveFrom: v.effectiveFrom, costMinuteRate: v.costMinuteRate, overheadRatePerMin: v.overheadRatePerMin, commissionPct: v.commissionPct, freightPerPc: v.freightPerPc, freightCurrency: v.freightCurrency, minMarginPct: v.minMarginPct },
      });
      return card.id;
    });
    revalidatePath("/rate-cards");
    return { ok: true, data: { id }, message: "Rate card version saved" };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { ok: false, error: "A rate card already starts on that date. Pick a different effective date.", fieldErrors: { effectiveFrom: "A version already starts on this date" } };
    }
    return toFailure(e);
  }
}
