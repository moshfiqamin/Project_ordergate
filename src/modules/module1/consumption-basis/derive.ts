// =============================================================================
// Derived numbers that depend on the enquiry quantity and ship date:
//   * bulletin total minutes            (Module 1 / Feature 3)
//   * material requirement + latest fabric in-house date   (Module 1 / Feature 4)
// Kept in ONE place so "save enquiry", "save bulletin" and "save consumption" all
// produce identical results. No "server-only": the seed script imports it too.
// =============================================================================
import type { Prisma } from "@prisma/client";
import { loadPlanningContext } from "@/modules/common/planning-context";
import { latestFabricIgnoringLoad } from "@/modules/module2/feasibility-check/calc";
import { totalMinutes } from "@/modules/module1/operation-bulletin/calc";
import { fabricPerPiece, withWastage, type FabricUnit } from "./calc";

type Tx = Prisma.TransactionClient;

/** Latest date the fabric must be in-house so sewing can finish by the ship date. */
export async function latestFabricDate(shipmentDate: Date, requiredMinutes: number, garmentCategory: string): Promise<Date> {
  const plan = await loadPlanningContext();
  const lines = plan.lines.filter((l) => l.active && l.categories.includes(garmentCategory));
  return latestFabricIgnoringLoad({ shipmentDate, requiredMinutes, lead: plan.lead, lines, ctx: plan.ctx }).latestFabric;
}

export type TrimIn = { name: string; unit: string; perPiece: number; unitPrice?: number | null; priceCurrency?: string };

/** Pure: per-piece fabric, total fabric and total of each trim, all grossed up by wastage. */
export function deriveMaterials(a: { unit: FabricUnit; consumption: number; wastagePct: number; quantity: number; trims: TrimIn[] }) {
  const perPc = fabricPerPiece(a.unit, a.consumption);
  return {
    fabricPerPiece: perPc,
    totalFabricRequired: withWastage(perPc, a.quantity, a.wastagePct),
    trims: a.trims.map((t) => ({ ...t, totalRequired: withWastage(t.perPiece, a.quantity, a.wastagePct) })),
  };
}

/** Re-derive everything stored for an enquiry after its quantity or ship date changed. */
export async function refreshDerivedForEnquiry(tx: Tx, enquiryId: string) {
  const e = await tx.enquiry.findUnique({ where: { id: enquiryId }, include: { style: true, bulletin: true, consumption: { include: { trims: true } } } });
  if (!e) return;
  const mins = e.bulletin ? totalMinutes(Number(e.bulletin.totalSmv), e.quantity) : 0;
  if (e.bulletin) await tx.bulletin.update({ where: { id: e.bulletin.id }, data: { totalMinutes: mins } });
  if (e.consumption) {
    const c = e.consumption;
    const d = deriveMaterials({ unit: c.fabricUnit, consumption: Number(c.fabricConsumption), wastagePct: Number(c.wastagePct), quantity: e.quantity, trims: c.trims.map((t) => ({ name: t.name, unit: t.unit, perPiece: Number(t.perPiece) })) });
    const latest = await latestFabricDate(e.shipmentDate, mins, e.style.category);
    await tx.consumptionBasis.update({ where: { id: c.id }, data: { fabricPerPiece: d.fabricPerPiece, totalFabricRequired: d.totalFabricRequired, latestFabricInhouse: latest } });
    for (const t of c.trims) {
      const total = d.trims.find((x) => x.name === t.name)?.totalRequired ?? 0;
      await tx.trimItem.update({ where: { id: t.id }, data: { totalRequired: total } });
    }
  }
}
