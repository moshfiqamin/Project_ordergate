"use server";
// =============================================================================
// MODULE 3 / FEATURE 2 - Calculate the price floor with live currency conversion.
// Order of work (and why):
//   1. permission check (merchandiser or commercial manager)
//   2. fetch/choose the USD->BDT rate FIRST, outside the database transaction (never hold a
//      transaction open over a network call)
//   3. in one transaction: gather inputs, refuse on any missing input, compute, store the immutable
//      snapshot (inputs, cost lines, rate card id, FX row id, stale flag) and write the audit record
// =============================================================================
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { toFailure, type ActionResult } from "@/lib/errors";
import { getUsdBdt } from "./fx";
import { storeCalc } from "./service";

export async function calculatePriceFloorAction(enquiryId: string): Promise<ActionResult<{ id: string; stale: boolean }>> {
  try {
    const user = await requirePermission("pricefloor.run");
    const fx = await getUsdBdt(); // outside the transaction

    const out = await prisma.$transaction((tx) => storeCalc(tx, user, enquiryId, fx), { timeout: 15_000 });

    revalidatePath(`/enquiries/${enquiryId}/costing`);
    return { ok: true, data: { id: out, stale: fx.stale }, message: fx.stale ? "Price floor calculated with a STALE exchange rate" : "Price floor calculated" };
  } catch (e) {
    return toFailure(e);
  }
}
