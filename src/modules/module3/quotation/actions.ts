"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { AppError, toFailure, type ActionResult } from "@/lib/errors";
import { issueQuotation } from "./service";

const refresh = (id: string) => [`/enquiries/${id}/quotations`, `/enquiries/${id}`, "/holds", "/capacity", "/"].forEach((p) => revalidatePath(p));

export async function issueQuotationAction(verdictId: string, fd: FormData): Promise<ActionResult> {
  try {
    const user = await requirePermission("quotation.issue");
    const q = await prisma.$transaction((tx) => issueQuotation(tx, user, verdictId, { priceUsd: Number(fd.get("priceUsd")), validDays: Number(fd.get("validDays")) }), { timeout: 30_000, maxWait: 15_000 });
    refresh(q.enquiryId);
    return { ok: true, data: undefined, message: `Issued ${q.reference} and held capacity` };
  } catch (e) {
    return toFailure(e);
  }
}

/** The merchandiser follows up and records what the buyer said; the planner acts on it. */
export async function recordResponseAction(quotationId: string, fd: FormData): Promise<ActionResult> {
  try {
    const user = await requirePermission("quotation.issue");
    const response = String(fd.get("buyerResponse"));
    if (!["PENDING", "ACCEPTED", "NEGOTIATING", "REJECTED"].includes(response)) throw new AppError("Choose a response.");
    const q = await prisma.$transaction(async (tx) => {
      const n = await tx.quotation.updateMany({ where: { id: quotationId, status: "ISSUED" }, data: { buyerResponse: response as "PENDING", buyerNote: String(fd.get("buyerNote") ?? "").trim().slice(0, 500) || null } });
      if (!n.count) throw new AppError("This quotation is no longer open.", "CONFLICT");
      await writeAudit(tx, user, { action: "quotation.response", entity: "Quotation", entityId: quotationId, after: { response } });
      return tx.quotation.findUniqueOrThrow({ where: { id: quotationId } });
    });
    refresh(q.enquiryId);
    return { ok: true, data: undefined, message: "Buyer response saved" };
  } catch (e) {
    return toFailure(e);
  }
}
