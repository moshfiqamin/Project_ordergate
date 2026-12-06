import "server-only";
// MODULE 1 / FEATURE 2 - read side of the operation + SMV library.
import type { OperationCategory, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { toISODay } from "@/lib/dates";

export type OpFilters = { q?: string; category?: string; machine?: string; garment?: string; inactive?: boolean };

export async function listOperations(f: OpFilters) {
  const where: Prisma.OperationWhereInput = {};
  if (f.category && f.category !== "ALL") where.category = f.category as OperationCategory;
  if (f.machine && f.machine !== "ALL") where.machineType = f.machine;
  if (f.garment && f.garment !== "ALL") where.garmentCategory = f.garment;
  if (!f.inactive) where.active = true;
  if (f.q?.trim()) where.OR = [{ name: { contains: f.q.trim(), mode: "insensitive" } }, { code: { contains: f.q.trim(), mode: "insensitive" } }];
  const rows = await prisma.operation.findMany({
    where, orderBy: { code: "asc" },
    include: { versions: { where: { effectiveTo: null }, take: 1 } },
  });
  return rows.map((o) => ({
    id: o.id, code: o.code, name: o.name, category: o.category, machineType: o.machineType, garmentCategory: o.garmentCategory,
    imageUrl: o.imageUrl, active: o.active, currentSmv: o.versions[0] ? Number(o.versions[0].smv) : null,
  }));
}

/** Distinct values for the filter drop-downs and the form suggestions. */
export async function operationFilterOptions() {
  const rows = await prisma.operation.findMany({ select: { machineType: true, garmentCategory: true } });
  return {
    machines: [...new Set(rows.map((r) => r.machineType))].sort(),
    garments: [...new Set(rows.map((r) => r.garmentCategory))].sort(),
  };
}

export async function getOperation(id: string) {
  const o = await prisma.operation.findUnique({
    where: { id },
    include: { versions: { orderBy: { version: "desc" }, include: { _count: { select: { bulletinOps: true } } } } },
  });
  if (!o) return null;
  const usage = await prisma.bulletinOperation.count({ where: { operationId: id } });
  return {
    id: o.id, code: o.code, name: o.name, category: o.category, machineType: o.machineType, garmentCategory: o.garmentCategory,
    description: o.description, imageUrl: o.imageUrl, active: o.active, usedInBulletins: usage,
    versions: o.versions.map((v, i, arr) => ({
      id: v.id, version: v.version, smv: Number(v.smv), previousSmv: arr[i + 1] ? Number(arr[i + 1].smv) : null,
      effectiveFrom: toISODay(v.effectiveFrom), effectiveTo: v.effectiveTo ? toISODay(v.effectiveTo) : null,
      note: v.note, createdByName: v.createdByName, usedBy: v._count.bulletinOps, current: v.effectiveTo === null,
    })),
  };
}
