"use server";
// The production planner manages holds; confirm and release reuse the capacity actions.
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { AppError, toFailure, type ActionResult } from "@/lib/errors";
import { addDays } from "@/lib/dates";
import { commitHoldAction, releaseCapacityAction } from "@/modules/module2/capacity-netting/actions";
import { closeQuotations } from "../quotation/close";

const refresh = () => ["/holds", "/capacity", "/"].forEach((p) => revalidatePath(p));
const whole = (v: unknown, min: number, max: number, label: string) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new AppError(`${label} must be a whole number from ${min} to ${max}.`);
  return n;
};

export async function confirmOrderAction(enquiryId: string): Promise<ActionResult> {
  const r = await commitHoldAction(enquiryId);
  if (r.ok) refresh();
  return r;
}

export async function withdrawHoldAction(enquiryId: string): Promise<ActionResult> {
  const r = await releaseCapacityAction(enquiryId, "OPEN");
  if (r.ok) refresh();
  return r;
}

export async function markLostAction(enquiryId: string, fd: FormData): Promise<ActionResult> {
  try {
    await requirePermission("capacity.allocate");
    const reason = String(fd.get("lostReason") ?? "").trim().slice(0, 300);
    if (reason.length < 3) return { ok: false, error: "Say why the order was lost." };
    await prisma.$transaction((tx) => closeQuotations(tx, enquiryId, "LOST", reason));
    const r = await releaseCapacityAction(enquiryId, "LOST");
    if (r.ok) refresh();
    return r;
  } catch (e) {
    return toFailure(e);
  }
}

export async function extendHoldAction(enquiryId: string, fd: FormData): Promise<ActionResult> {
  try {
    const user = await requirePermission("capacity.allocate");
    const days = whole(fd.get("days"), 1, 30, "Days");
    await prisma.$transaction(async (tx) => {
      const now = new Date();
      const first = await tx.capacityAllocation.findFirst({ where: { enquiryId, status: "HELD", expiresAt: { gt: now } } });
      if (!first) throw new AppError("There is no live hold to extend. It may have expired.", "CONFLICT");
      const until = addDays(first.expiresAt!, days);
      await tx.capacityAllocation.updateMany({ where: { enquiryId, status: "HELD", expiresAt: { gt: now } }, data: { expiresAt: until } });
      await tx.quotation.updateMany({ where: { enquiryId, status: "ISSUED" }, data: { validUntil: until } });
      await writeAudit(tx, user, { action: "capacity.hold.extend", entity: "Enquiry", entityId: enquiryId, after: { until: until.toISOString() } });
    });
    refresh();
    return { ok: true, data: undefined, message: `Hold extended by ${days} day${days > 1 ? "s" : ""}` };
  } catch (e) {
    return toFailure(e);
  }
}

export async function saveHoldSettingsAction(fd: FormData): Promise<ActionResult> {
  try {
    const user = await requirePermission("capacity.allocate");
    const data = { holdValidityDays: whole(fd.get("holdValidityDays"), 1, 60, "Validity"), holdWarningDays: whole(fd.get("holdWarningDays"), 1, 30, "Warning") };
    await prisma.$transaction(async (tx) => {
      await tx.factorySettings.upsert({ where: { id: 1 }, update: data, create: { id: 1, weeklyOffDays: [5], ...data } });
      await writeAudit(tx, user, { action: "settings.holds", entity: "FactorySettings", entityId: "1", after: data });
    });
    refresh();
    return { ok: true, data: undefined, message: "Hold settings saved" };
  } catch (e) {
    return toFailure(e);
  }
}
