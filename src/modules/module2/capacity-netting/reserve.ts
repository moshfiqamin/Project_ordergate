// Reserve line minutes inside an open transaction. Shared by the planner's buttons and by quotation
// issue. Takes an advisory lock per line-week BEFORE re-reading what is free, so two users can never
// commit the same minutes.
import type { Tx } from "@/lib/prisma";
import { AppError } from "@/lib/errors";
import { addDays, parseDay, weekStartSat, toISODay } from "@/lib/dates";
import { runFeasibility } from "@/modules/module2/feasibility-check/service";

export async function reserveInTx(tx: Tx, enquiryId: string, mode: "HELD" | "COMMITTED", createdByName: string, opts: { shipDate?: Date; validDays?: number } = {}) {
  const pre = await runFeasibility(tx, enquiryId, opts);
  if (!pre) throw new AppError("Enquiry not found.", "NOT_FOUND");
  if (pre.enquiry.status === "CONFIRMED" || pre.enquiry.status === "LOST") throw new AppError(`A ${pre.enquiry.status.toLowerCase()} enquiry cannot reserve capacity.`, "CONFLICT");
  if (!pre.input || !pre.result) throw new AppError("Build the operation bulletin first. Capacity cannot be reserved without required minutes.", "VALIDATION");

  const from = parseDay(pre.result.earliestSewStart ?? pre.enquiry.shipmentDate)!;
  const to = parseDay(pre.result.sewEnd ?? pre.enquiry.shipmentDate)!;
  const keys: string[] = [];
  for (const l of pre.eligibleLines) for (let ws = weekStartSat(from); ws <= to; ws = addDays(ws, 7)) keys.push(`${l.id}|${toISODay(ws)}`);
  for (const k of keys.sort()) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${k}))`;

  const fresh = await runFeasibility(tx, enquiryId, opts);
  if (!fresh?.input || !fresh.result) throw new AppError("Enquiry changed. Reload and try again.", "CONFLICT");
  if (!fresh.result.feasible) throw new AppError(`Cannot reserve: ${fresh.result.headline}`, "CONFLICT");
  const total = fresh.cells.reduce((s, c) => s + c.minutes, 0);
  if (total < fresh.input.requiredMinutes - fresh.cells.length) throw new AppError("The free capacity changed while you were reserving. Run the check again.", "CONFLICT");

  const settings = await tx.factorySettings.findUnique({ where: { id: 1 } });
  const expiresAt = mode === "HELD" ? addDays(new Date(), opts.validDays ?? settings?.holdValidityDays ?? 7) : null;
  await tx.capacityAllocation.deleteMany({ where: { enquiryId, status: { in: ["HELD", "RELEASED"] } } });
  await tx.capacityAllocation.createMany({ data: fresh.cells.map((c) => ({ enquiryId, lineId: c.lineId, weekStart: parseDay(c.weekStart)!, minutes: c.minutes, status: mode, expiresAt, createdByName })) });
  await tx.enquiry.update({ where: { id: enquiryId }, data: { status: mode === "HELD" ? "QUOTED" : "CONFIRMED" } });
  return { total, cells: fresh.cells.length, expiresAt, run: fresh, allocation: fresh.cells };
}
