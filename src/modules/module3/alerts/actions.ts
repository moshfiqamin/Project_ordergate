"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { AppError, toFailure, type ActionResult } from "@/lib/errors";
import { scanAlerts } from "./service";

export async function checkAlertsAction(): Promise<ActionResult> {
  try {
    await requirePermission("reports.run");
    const n = await scanAlerts();
    revalidatePath("/alerts");
    return { ok: true, data: undefined, message: n ? `${n} condition${n > 1 ? "s" : ""} need attention` : "Nothing needs attention" };
  } catch (e) {
    return toFailure(e);
  }
}

export async function acknowledgeAlertAction(id: string): Promise<ActionResult> {
  try {
    await requirePermission("reports.run");
    // the alert stays open for its event, so the same condition is not raised again
    await prisma.alert.update({ where: { id }, data: { acknowledgedAt: new Date() } });
    revalidatePath("/alerts");
    return { ok: true, data: undefined, message: "Marked as followed up" };
  } catch (e) {
    return toFailure(e);
  }
}

export async function saveAlertSettingsAction(fd: FormData): Promise<ActionResult> {
  try {
    const user = await requirePermission("alerts.settings");
    const unansweredDays = Number(fd.get("unansweredDays")), fxAlertThresholdPct = Number(fd.get("fxAlertThresholdPct"));
    if (!Number.isInteger(unansweredDays) || unansweredDays < 1 || unansweredDays > 60) throw new AppError("Days must be a whole number from 1 to 60.");
    if (!(fxAlertThresholdPct > 0 && fxAlertThresholdPct <= 50)) throw new AppError("The rate threshold must be above 0 and at most 50%.");
    const data = { unansweredDays, fxAlertThresholdPct };
    await prisma.$transaction(async (tx) => {
      await tx.factorySettings.upsert({ where: { id: 1 }, update: data, create: { id: 1, weeklyOffDays: [5], ...data } });
      await writeAudit(tx, user, { action: "settings.alerts", entity: "FactorySettings", entityId: "1", after: data });
    });
    revalidatePath("/alerts");
    return { ok: true, data: undefined, message: "Alert settings saved" };
  } catch (e) {
    return toFailure(e);
  }
}
