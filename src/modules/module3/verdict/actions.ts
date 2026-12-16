"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { toFailure, type ActionResult } from "@/lib/errors";
import { createVerdict } from "./service";
import { OUTCOME_LABEL } from "./calc";

export async function produceVerdictAction(enquiryId: string): Promise<ActionResult> {
  try {
    const user = await requirePermission("verdict.run");
    const v = await prisma.$transaction((tx) => createVerdict(tx, user, enquiryId), { timeout: 30_000 });
    revalidatePath(`/enquiries/${enquiryId}/verdict`);
    return { ok: true, data: undefined, message: `Verdict: ${OUTCOME_LABEL[v.outcome]}` };
  } catch (e) {
    return toFailure(e);
  }
}
