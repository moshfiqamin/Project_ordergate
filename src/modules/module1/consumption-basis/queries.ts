import "server-only";
// MODULE 1 / FEATURE 4 - data for the consumption basis page.
import { prisma } from "@/lib/prisma";
import { toISODay, addDays } from "@/lib/dates";

export async function getConsumptionPage(enquiryId: string) {
  const e = await prisma.enquiry.findUnique({
    where: { id: enquiryId },
    include: { style: true, bulletin: true, consumption: { include: { trims: { orderBy: { name: "asc" } } } } },
  });
  if (!e) return null;
  const c = e.consumption;
  return {
    enquiry: { id: e.id, reference: e.reference, quantity: e.quantity, status: e.status, shipmentDate: toISODay(e.shipmentDate), style: { code: e.style.code, name: e.style.name, imageUrl: e.style.imageUrl } },
    hasBulletin: !!e.bulletin,
    basis: c ? {
      fabricName: c.fabricName, fabricUnit: c.fabricUnit, fabricConsumption: Number(c.fabricConsumption), wastagePct: Number(c.wastagePct),
      supplierLeadDays: c.supplierLeadDays, fabricUnitPrice: c.fabricUnitPrice === null ? null : Number(c.fabricUnitPrice), fabricPriceCurrency: c.fabricPriceCurrency as "BDT" | "USD", fabricPerPiece: Number(c.fabricPerPiece), totalFabricRequired: Number(c.totalFabricRequired),
      latestFabricInhouse: toISODay(c.latestFabricInhouse), orderFabricBy: toISODay(addDays(c.latestFabricInhouse, -c.supplierLeadDays)),
      trims: c.trims.map((t) => ({ name: t.name, unit: t.unit, perPiece: Number(t.perPiece), unitPrice: t.unitPrice === null ? null : Number(t.unitPrice), priceCurrency: t.priceCurrency as "BDT" | "USD", totalRequired: Number(t.totalRequired) })),
    } : null,
  };
}
