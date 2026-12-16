// "Issue and Version Quotations": snapshot the basis of the offer and place a tentative capacity hold.
import type { Tx } from "@/lib/prisma";
import type { SessionUser } from "@/lib/rbac";
import { AppError } from "@/lib/errors";
import { writeAudit } from "@/lib/audit";
import { parseDay, toISODay } from "@/lib/dates";
import { efficiencyOn } from "@/modules/module2/production-lines/calc";
import { reserveInTx } from "@/modules/module2/capacity-netting/reserve";
import { inputsFingerprint } from "../verdict/service";
import { atLeast } from "../verdict/calc";
import { closeQuotations } from "./close";
import { quoteTerms } from "./terms";

export async function issueQuotation(tx: Tx, user: SessionUser, verdictId: string, input: { priceUsd: number; validDays: number }) {
  const v = await tx.verdict.findUnique({ where: { id: verdictId }, include: { enquiry: true, calc: true, overrides: { orderBy: { createdAt: "desc" }, take: 1 } } });
  if (!v) throw new AppError("Verdict not found.", "NOT_FOUND");
  // one quotation at a time per enquiry, so a double click cannot create two versions
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"quote:" + v.enquiryId}))`;
  const latest = await tx.verdict.findFirst({ where: { enquiryId: v.enquiryId }, orderBy: { version: "desc" } });
  if (latest?.id !== v.id) throw new AppError("A newer verdict exists. Quote from the newest one.", "CONFLICT");
  if ((await inputsFingerprint(tx, v.enquiryId)).hash !== v.inputsHash) throw new AppError("The enquiry or its costing changed since this verdict. Produce a new verdict first.", "CONFLICT");
  if (v.enquiry.status === "CONFIRMED" || v.enquiry.status === "LOST") throw new AppError(`A ${v.enquiry.status.toLowerCase()} enquiry cannot be quoted.`, "CONFLICT");

  const terms = quoteTerms(v, v.overrides[0]);
  if (!terms.ok) throw new AppError(terms.why, "VALIDATION");
  if (!(input.priceUsd > 0) || !atLeast(input.priceUsd, terms.minPrice)) throw new AppError(`The price cannot be below $${terms.minPrice.toFixed(4)}. A commercial manager override is needed for a lower price.`, "VALIDATION");
  if (!Number.isInteger(input.validDays) || input.validDays < 1 || input.validDays > 60) throw new AppError("Validity must be a whole number of days from 1 to 60.", "VALIDATION");

  const version = ((await tx.quotation.aggregate({ where: { enquiryId: v.enquiryId }, _max: { version: true } }))._max.version ?? 0) + 1;
  await closeQuotations(tx, v.enquiryId, "SUPERSEDED");
  const shipDate = parseDay(terms.shipDate)!;
  const hold = await reserveInTx(tx, v.enquiryId, "HELD", user.name, { shipDate, validDays: input.validDays });
  const day = toISODay(hold.run.input!.today);
  const lines = hold.run.input!.lines.map((l) => ({ lineId: l.id, code: l.code, efficiencyPct: efficiencyOn(l.revisions, day), minutes: hold.allocation.filter((c) => c.lineId === l.id).reduce((s, c) => s + c.minutes, 0) }));
  const q = await tx.quotation.create({
    data: {
      reference: `${v.enquiry.reference}-Q${version}`, enquiryId: v.enquiryId, verdictId, version, priceUsd: input.priceUsd, floorUsd: v.floorUsd,
      shipmentDate: shipDate, validUntil: hold.expiresAt!, smv: v.calc.smv, fxRateValue: v.calc.fxRateValue, createdByName: user.name,
      snapshot: { assumptions: v.assumptions, costLines: v.calc.lines, costInputs: v.calc.inputs, lines, heldMinutes: hold.total, requiredMinutes: hold.run.input!.requiredMinutes },
    },
  });
  if (v.overrides[0]) await tx.verdictOverride.update({ where: { id: v.overrides[0].id }, data: { appliesToVersion: version } });
  await writeAudit(tx, user, { action: "quotation.issue", entity: "Quotation", entityId: q.id, after: { reference: q.reference, priceUsd: input.priceUsd, shipmentDate: terms.shipDate, heldMinutes: hold.total } });
  return q;
}
