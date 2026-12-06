import "server-only";
// =============================================================================
// MODULE 1 / FEATURE 1 - read side. Returns plain numbers/strings (never Prisma
// Decimal objects) so results can be handed straight to Client Components.
// =============================================================================
import type { EnquiryStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { toISODay } from "@/lib/dates";

export async function listEnquiries(opts: { q?: string; status?: string }) {
  const where: Prisma.EnquiryWhereInput = {};
  if (opts.status && opts.status !== "ALL") where.status = opts.status as EnquiryStatus;
  if (opts.q?.trim()) {
    const q = opts.q.trim();
    where.OR = [
      { reference: { contains: q, mode: "insensitive" } },
      { buyerName: { contains: q, mode: "insensitive" } },
      { style: { code: { contains: q, mode: "insensitive" } } },
    ];
  }
  const rows = await prisma.enquiry.findMany({ where, orderBy: { createdAt: "desc" }, include: { style: true, bulletin: true } });
  return rows.map((e) => ({
    id: e.id, reference: e.reference, buyerName: e.buyerName, styleCode: e.style.code, styleName: e.style.name,
    quantity: e.quantity, price: Number(e.targetPricePerPc), shipmentDate: toISODay(e.shipmentDate), status: e.status,
    hasBulletin: !!e.bulletin,
  }));
}

export async function listStyles() {
  const rows = await prisma.style.findMany({ orderBy: { code: "asc" } });
  return rows.map((s) => ({ id: s.id, code: s.code, name: s.name, category: s.category, imageUrl: s.imageUrl, description: s.description }));
}

export async function getEnquiry(id: string) {
  const e = await prisma.enquiry.findUnique({
    where: { id },
    include: { style: true, breakdown: true, createdBy: { select: { name: true } }, bulletin: true, consumption: true },
  });
  if (!e) return null;
  return {
    id: e.id, reference: e.reference, buyerName: e.buyerName, styleId: e.styleId, style: { code: e.style.code, name: e.style.name, category: e.style.category, imageUrl: e.style.imageUrl },
    quantity: e.quantity, price: Number(e.targetPricePerPc), currency: e.currency, shipmentDate: toISODay(e.shipmentDate), status: e.status,
    createdByName: e.createdBy.name, createdAt: e.createdAt.toISOString(),
    cells: e.breakdown.map((b) => ({ colour: b.colour, size: b.size, quantity: b.quantity })),
    bulletin: e.bulletin ? { totalSmv: Number(e.bulletin.totalSmv), totalMinutes: Number(e.bulletin.totalMinutes) } : null,
    consumption: e.consumption ? { fabricName: e.consumption.fabricName, latestFabricInhouse: toISODay(e.consumption.latestFabricInhouse) } : null,
  };
}

/** Next free reference of the form ENQ-<year>-<4 digits>. The DB unique index is the final guard. */
export async function nextReference(year = new Date().getFullYear()): Promise<string> {
  const rows = await prisma.enquiry.findMany({ where: { reference: { startsWith: `ENQ-${year}-` } }, select: { reference: true } });
  const max = rows.reduce((m, r) => Math.max(m, Number(r.reference.split("-")[2]) || 0), 0);
  return `ENQ-${year}-${String(max + 1).padStart(4, "0")}`;
}
