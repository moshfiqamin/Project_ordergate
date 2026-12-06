import "server-only";
// MODULE 1 / FEATURE 3 - data for the bulletin builder page.
import { prisma } from "@/lib/prisma";
import { today, toISODay } from "@/lib/dates";
import { currentVersions } from "@/modules/module1/operation-library/resolve";

export type BulletinLineView = {
  key: string; kind: "existing" | "library" | "custom"; id?: string; operationId?: string;
  code: string; name: string; machineType: string; category: "CUTTING" | "SEWING" | "FINISHING"; smv: number;
  version?: number; currentSmv?: number | null; custom?: boolean;
};

export async function getBulletinPage(enquiryId: string) {
  const e = await prisma.enquiry.findUnique({
    where: { id: enquiryId },
    include: { style: true, bulletin: { include: { operations: { orderBy: { sequence: "asc" }, include: { smvVersion: true } } } } },
  });
  if (!e) return null;
  const ops = await prisma.operation.findMany({ where: { active: true }, orderBy: { code: "asc" } });
  const cur = await currentVersions(prisma, ops.map((o) => o.id), today());
  const library = ops.filter((o) => cur.has(o.id)).map((o) => ({
    id: o.id, code: o.code, name: o.name, machineType: o.machineType, category: o.category, garmentCategory: o.garmentCategory,
    smv: Number(cur.get(o.id)!.smv), version: cur.get(o.id)!.version,
  }));
  // current SMV for lines already in the bulletin (to flag "newer version available")
  const usedIds = (e.bulletin?.operations ?? []).map((l) => l.operationId).filter((x): x is string => !!x);
  const usedCur = await currentVersions(prisma, usedIds, today());
  const lines: BulletinLineView[] = (e.bulletin?.operations ?? []).map((l) => ({
    key: l.id, kind: "existing", id: l.id, operationId: l.operationId ?? undefined, code: l.code, name: l.name, machineType: l.machineType,
    category: l.category, smv: Number(l.smv), version: l.smvVersion?.version, custom: l.isCustom,
    currentSmv: l.operationId && usedCur.get(l.operationId) ? Number(usedCur.get(l.operationId)!.smv) : null,
  }));
  return {
    enquiry: { id: e.id, reference: e.reference, quantity: e.quantity, buyerName: e.buyerName, status: e.status, style: { code: e.style.code, name: e.style.name, category: e.style.category, imageUrl: e.style.imageUrl } },
    lines, library, savedAt: e.bulletin ? toISODay(e.bulletin.updatedAt) : null,
  };
}
