"use server";
// =============================================================================
// MODULE 1 / FEATURE 4 - Record fabric and trim consumption basis (merchandiser).
// Derives on the server: per-piece fabric, total material requirement (with wastage)
// and the LATEST FABRIC IN-HOUSE DATE (working backwards from the ship date using the
// calendar, lead times and the bulletin's production minutes).
// =============================================================================
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { AppError, toFailure, type ActionResult } from "@/lib/errors";
import { consumptionSchema } from "./schema";
import { deriveMaterials, latestFabricDate } from "./derive";

export async function saveConsumptionAction(raw: unknown): Promise<ActionResult> {
  try {
    const user = await requirePermission("consumption.write");
    const v = consumptionSchema.parse(raw);
    const names = v.trims.map((t) => t.name.toLowerCase());
    if (new Set(names).size !== names.length) throw new AppError("Each trim may be listed once.", "VALIDATION", { trims: "Duplicate trim name" });

    await prisma.$transaction(async (tx) => {
      const e = await tx.enquiry.findUnique({ where: { id: v.enquiryId }, include: { style: true, bulletin: true, consumption: true } });
      if (!e) throw new AppError("Enquiry not found.", "NOT_FOUND");
      if (e.status === "CONFIRMED" || e.status === "LOST") throw new AppError("A confirmed or lost enquiry is locked.", "CONFLICT");

      const d = deriveMaterials({ unit: v.fabricUnit, consumption: v.fabricConsumption, wastagePct: v.wastagePct, quantity: e.quantity, trims: v.trims.map((t) => ({ name: t.name, unit: t.unit, perPiece: t.perPiece, unitPrice: t.unitPrice, priceCurrency: t.priceCurrency })) });
      const mins = e.bulletin ? Number(e.bulletin.totalMinutes) : 0;
      const latest = await latestFabricDate(e.shipmentDate, mins, e.style.category);

      const data = {
        fabricName: v.fabricName, fabricUnit: v.fabricUnit, fabricConsumption: v.fabricConsumption, wastagePct: v.wastagePct,
        supplierLeadDays: v.supplierLeadDays, fabricUnitPrice: v.fabricUnitPrice, fabricPriceCurrency: v.fabricPriceCurrency, fabricPerPiece: d.fabricPerPiece, totalFabricRequired: d.totalFabricRequired, latestFabricInhouse: latest,
      };
      if (e.consumption) await tx.trimItem.deleteMany({ where: { basisId: e.consumption.id } });
      const basis = await tx.consumptionBasis.upsert({
        where: { enquiryId: e.id },
        create: { enquiryId: e.id, ...data, trims: { create: d.trims } },
        update: { ...data, trims: { create: d.trims } },
      });
      await writeAudit(tx, user, {
        action: e.consumption ? "consumption.update" : "consumption.create", entity: "ConsumptionBasis", entityId: basis.id,
        before: e.consumption ? { consumption: Number(e.consumption.fabricConsumption), wastagePct: Number(e.consumption.wastagePct), fabricUnitPrice: e.consumption.fabricUnitPrice === null ? null : Number(e.consumption.fabricUnitPrice) } : undefined,
        after: { consumption: v.fabricConsumption, wastagePct: v.wastagePct, totalFabric: d.totalFabricRequired, trims: d.trims.length, fabricUnitPrice: v.fabricUnitPrice, fabricPriceCurrency: v.fabricPriceCurrency },
      });
    });
    revalidatePath(`/enquiries/${v.enquiryId}`);
    revalidatePath(`/enquiries/${v.enquiryId}/consumption`);
    return { ok: true, data: undefined, message: "Consumption basis saved" };
  } catch (e) {
    return toFailure(e);
  }
}
