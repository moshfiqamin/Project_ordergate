"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { AppError, toFailure, type ActionResult } from "@/lib/errors";
import { parseDay, toISODay } from "@/lib/dates";
import { listOrders } from "./service";

const pct = (v: number, label: string) => {
  if (!(v > 1.5 && v <= 100)) throw new AppError(`${label}: enter efficiency as a percentage, for example 58.`);
  return v;
};

export async function saveActualsAction(enquiryId: string, fd: FormData): Promise<ActionResult> {
  try {
    const user = await requirePermission("variance.write");
    const [order] = await listOrders(enquiryId);
    if (!order) throw new AppError("This is not a confirmed order.", "NOT_FOUND");
    const rows = order.lines.filter((l) => String(fd.get(`smv_${l.lineId}`) ?? "") !== "" || String(fd.get(`eff_${l.lineId}`) ?? "") !== "").map((l) => {
      const actualSmv = Number(fd.get(`smv_${l.lineId}`));
      if (!(actualSmv > 0 && actualSmv < 1000)) throw new AppError(`${l.lineCode}: enter the achieved SMV in minutes.`);
      return { l, actualSmv, actualEfficiencyPct: pct(Number(fd.get(`eff_${l.lineId}`)), l.lineCode), note: String(fd.get(`note_${l.lineId}`) ?? "").trim().slice(0, 300) || null };
    });
    if (!rows.length) throw new AppError("Enter the actual values for at least one line.");
    await prisma.$transaction(async (tx) => {
      for (const { l, ...r } of rows) {
        const data = { ...r, minutes: l.minutes, recordedByName: user.name };
        await tx.orderActual.upsert({ where: { enquiryId_lineId: { enquiryId, lineId: l.lineId } }, update: data, create: { ...data, enquiryId, lineId: l.lineId, assumedSmv: l.assumedSmv, assumedEfficiencyPct: l.assumedEff } });
      }
      await writeAudit(tx, user, { action: "variance.record", entity: "Enquiry", entityId: enquiryId, after: { lines: rows.length } });
    });
    ["/variance", `/variance/${enquiryId}`, "/reports"].forEach((p) => revalidatePath(p));
    return { ok: true, data: undefined, message: "Actuals saved" };
  } catch (e) {
    return toFailure(e);
  }
}

/** The learning loop: a new dated efficiency revision, so earlier estimates stay reproducible. */
export async function applyEfficiencyAction(enquiryId: string, lineId: string, fd: FormData): Promise<ActionResult> {
  try {
    const user = await requirePermission("variance.write");
    const efficiencyPct = pct(Number(fd.get("efficiencyPct")), "New efficiency");
    const effectiveFrom = parseDay(String(fd.get("effectiveFrom")));
    if (!effectiveFrom || toISODay(effectiveFrom) < toISODay(new Date())) throw new AppError("Choose today or a later date.");
    const e = await prisma.enquiry.findUniqueOrThrow({ where: { id: enquiryId } });
    if (await prisma.efficiencyRevision.findUnique({ where: { lineId_effectiveFrom: { lineId, effectiveFrom } } })) throw new AppError("This line already has a change on that date. Choose another date.", "CONFLICT");
    await prisma.$transaction(async (tx) => {
      await tx.efficiencyRevision.create({ data: { lineId, efficiencyPct, effectiveFrom, reason: `Variance review of ${e.reference}`, createdByName: user.name } });
      await writeAudit(tx, user, { action: "line.efficiency.from_variance", entity: "ProductionLine", entityId: lineId, after: { efficiencyPct, effectiveFrom: toISODay(effectiveFrom), enquiry: e.reference } });
    });
    ["/variance", `/variance/${enquiryId}`, "/lines", "/capacity"].forEach((p) => revalidatePath(p));
    return { ok: true, data: undefined, message: "Line efficiency profile updated" };
  } catch (err) {
    return toFailure(err);
  }
}
