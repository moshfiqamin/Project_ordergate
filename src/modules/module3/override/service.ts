// "Record Decision Overrides with Mandatory Reason". An override may change the decision or the price,
// but never creates line capacity: a date with no feasible window stays impossible.
import type { Tx } from "@/lib/prisma";
import type { SessionUser } from "@/lib/rbac";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";
import { inputsFingerprint } from "../verdict/service";
import { OUTCOME_LABEL } from "../verdict/calc";
import { raiseAlert, commercialEmails } from "../alerts/raise";

export async function createOverride(tx: Tx, user: SessionUser, verdictId: string, input: { toOutcome: "ACCEPT" | "DECLINE"; approvedPriceUsd: number | null; reason: string }) {
  const v = await tx.verdict.findUnique({ where: { id: verdictId }, include: { enquiry: { include: { createdBy: true } } } });
  if (!v) throw new AppError("Verdict not found.", "NOT_FOUND");
  const latest = await tx.verdict.findFirst({ where: { enquiryId: v.enquiryId }, orderBy: { version: "desc" } });
  if (latest?.id !== v.id) throw new AppError("A newer verdict exists. Override the newest one.", "CONFLICT");
  if ((await inputsFingerprint(tx, v.enquiryId)).hash !== v.inputsHash) throw new AppError("The enquiry changed since this verdict. Produce a new verdict first.", "CONFLICT");
  if (v.enquiry.status === "CONFIRMED" || v.enquiry.status === "LOST") throw new AppError("This enquiry is already closed.", "CONFLICT");
  const reason = input.reason.trim();
  if (reason.length < 10) throw new AppError("Write a reason of at least 10 characters. An override cannot be saved without one.", "VALIDATION");
  if (input.toOutcome === v.outcome) throw new AppError(`The verdict is already ${OUTCOME_LABEL[v.outcome]}.`, "VALIDATION");
  const price = input.toOutcome === "ACCEPT" ? input.approvedPriceUsd ?? Number(v.targetUsd) : null;
  if (price !== null && !(price > 0)) throw new AppError("The approved price must be above zero.", "VALIDATION");

  const q = await tx.quotation.aggregate({ where: { enquiryId: v.enquiryId }, _max: { version: true } });
  const o = await tx.verdictOverride.create({
    data: { enquiryId: v.enquiryId, verdictId, fromOutcome: v.outcome, toOutcome: input.toOutcome, approvedPriceUsd: price, reason, appliesToVersion: (q._max.version ?? 0) + 1, createdById: user.id, createdByName: user.name },
  });
  await writeAudit(tx, user, { action: "verdict.override", entity: "VerdictOverride", entityId: o.id, reason, before: { outcome: v.outcome }, after: { outcome: input.toOutcome, approvedPriceUsd: price, quotationVersion: o.appliesToVersion } });
  await raiseAlert(tx, {
    type: "OVERRIDE", eventKey: `OVERRIDE:${o.id}`, enquiryId: v.enquiryId,
    title: `Verdict overridden on ${v.enquiry.reference}`,
    body: `${user.name} changed "${OUTCOME_LABEL[v.outcome]}" to "${OUTCOME_LABEL[input.toOutcome]}"${price !== null ? ` at $${price.toFixed(4)}` : ""}. Reason: ${reason}`,
    recipients: [v.enquiry.createdBy.email, ...(await commercialEmails(tx))],
  });
  return o;
}
