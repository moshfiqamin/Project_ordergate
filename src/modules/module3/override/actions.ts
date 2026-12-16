"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { toFailure, type ActionResult } from "@/lib/errors";
import { deliverPending } from "../alerts/service";
import { createOverride } from "./service";

export async function recordOverrideAction(verdictId: string, fd: FormData): Promise<ActionResult> {
  try {
    const user = await requirePermission("override.write");
    const toOutcome = fd.get("toOutcome") === "DECLINE" ? "DECLINE" : "ACCEPT";
    const raw = String(fd.get("approvedPriceUsd") ?? "").trim();
    const o = await prisma.$transaction((tx) => createOverride(tx, user, verdictId, { toOutcome, approvedPriceUsd: raw ? Number(raw) : null, reason: String(fd.get("reason") ?? "") }));
    await deliverPending(); // after the commit: never hold a transaction open over a network call
    revalidatePath(`/enquiries/${o.enquiryId}/verdict`);
    return { ok: true, data: undefined, message: "Override recorded" };
  } catch (e) {
    return toFailure(e);
  }
}
