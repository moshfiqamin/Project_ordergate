// Close whatever quotation is still open for an enquiry (confirmed, lost, withdrawn or replaced).
import type { QuotationStatus } from "@prisma/client";
import type { Tx } from "@/lib/prisma";

export async function closeQuotations(tx: Tx, enquiryId: string, status: QuotationStatus, lostReason?: string) {
  await tx.quotation.updateMany({ where: { enquiryId, status: "ISSUED" }, data: { status, closedAt: new Date(), lostReason } });
}
