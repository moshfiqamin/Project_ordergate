// Demo records for verdicts, quotations, overrides, holds, variance and alerts. They are created through
// the same services the screens use, so the demo data is always consistent.
import { prisma } from "../src/lib/prisma";
import { addDays } from "../src/lib/dates";
import { storeCalc } from "../src/modules/module3/price-floor/service";
import { createVerdict } from "../src/modules/module3/verdict/service";
import { createOverride } from "../src/modules/module3/override/service";
import { issueQuotation } from "../src/modules/module3/quotation/service";

export async function seedDecisions() {
  const by = async (role: "MERCHANDISER" | "COMMERCIAL_MANAGER") => {
    const u = await prisma.user.findFirstOrThrow({ where: { role } });
    return { id: u.id, name: u.name, email: u.email, role: u.role };
  };
  const merch = await by("MERCHANDISER"), commercial = await by("COMMERCIAL_MANAGER");
  const fxRow = await prisma.fxRate.findFirstOrThrow();
  const fx = { id: fxRow.id, rate: Number(fxRow.rate), stale: false };
  const run = <T>(f: (tx: Parameters<typeof storeCalc>[0]) => Promise<T>) => prisma.$transaction(f, { timeout: 60_000, maxWait: 20_000 });
  const enquiry = (reference: string) => prisma.enquiry.findUniqueOrThrow({ where: { reference } });
  const verdictFor = async (reference: string) => {
    const e = await enquiry(reference);
    await run((tx) => storeCalc(tx, merch, e.id, fx));
    return { e, v: await run((tx) => createVerdict(tx, merch, e.id)) };
  };

  // 0045: quoted, hold expires within a day (hold-expiry alert)
  const a = await verdictFor("ENQ-2027-0045");
  if (a.v.outcome !== "ACCEPT") await run((tx) => createOverride(tx, commercial, a.v.id, { toOutcome: "ACCEPT", approvedPriceUsd: 3.4, reason: "Repeat buyer, accepted at their target price" }));
  await run((tx) => issueQuotation(tx, merch, a.v.id, { priceUsd: 3.4, validDays: 1 }));

  // 0046: quoted and then lost
  const b = await verdictFor("ENQ-2027-0046");
  if (b.v.outcome !== "ACCEPT") await run((tx) => createOverride(tx, commercial, b.v.id, { toOutcome: "ACCEPT", approvedPriceUsd: 3.0, reason: "Entry order for a new sportswear buyer" }));
  const lost = await run((tx) => issueQuotation(tx, merch, b.v.id, { priceUsd: 3.0, validDays: 7 }));
  await prisma.capacityAllocation.updateMany({ where: { enquiryId: b.e.id }, data: { status: "RELEASED" } });
  await prisma.quotation.update({ where: { id: lost.id }, data: { status: "LOST", closedAt: new Date(), lostReason: "Buyer placed the order with a cheaper supplier" } });
  await prisma.enquiry.update({ where: { id: b.e.id }, data: { status: "LOST" } });

  // 0047: priced below cost by override, confirmed, then produced slower than planned (loss-making)
  const c = await verdictFor("ENQ-2027-0047");
  await run((tx) => createOverride(tx, commercial, c.v.id, { toOutcome: "ACCEPT", approvedPriceUsd: 1.2, reason: "Loss leader to win Delta Basics, approved for one order" }));
  const won = await run((tx) => issueQuotation(tx, merch, c.v.id, { priceUsd: 1.2, validDays: 7 }));
  await prisma.capacityAllocation.updateMany({ where: { enquiryId: c.e.id, status: "HELD" }, data: { status: "COMMITTED", expiresAt: null } });
  await prisma.quotation.update({ where: { id: won.id }, data: { status: "CONFIRMED", buyerResponse: "ACCEPTED", closedAt: new Date() } });
  await prisma.enquiry.update({ where: { id: c.e.id }, data: { status: "CONFIRMED" } });
  const snapshot = won.snapshot as unknown as { lines: { lineId: string; efficiencyPct: number; minutes: number }[] };
  for (const l of snapshot.lines.filter((x) => x.minutes > 0)) {
    await prisma.orderActual.create({ data: { enquiryId: c.e.id, lineId: l.lineId, minutes: l.minutes, assumedSmv: won.smv, assumedEfficiencyPct: l.efficiencyPct, actualSmv: Number(won.smv) * 1.08, actualEfficiencyPct: l.efficiencyPct - 9, note: "Slow start on the collar operation", recordedByName: "Jubair" } });
  }

  // 0042 was confirmed earlier: give it its verdict and confirmed quotation (actuals left for the engineer)
  const d = await verdictFor("ENQ-2027-0042");
  // 0043 is already on hold: attach the quotation behind that hold, priced at an older exchange rate
  const f = await verdictFor("ENQ-2027-0043");
  for (const [x, status] of [[d, "CONFIRMED"], [f, "ISSUED"]] as const) {
    const calc = await prisma.priceFloorCalc.findUniqueOrThrow({ where: { id: x.v.calcId } });
    const allocs = await prisma.capacityAllocation.findMany({ where: { enquiryId: x.e.id }, include: { line: { include: { efficiencyRevisions: { orderBy: { effectiveFrom: "desc" }, take: 1 } } } } });
    const lines = [...new Map(allocs.map((al) => [al.lineId, al])).values()].map((al) => ({ lineId: al.lineId, code: al.line.code, efficiencyPct: Number(al.line.efficiencyRevisions[0].efficiencyPct), minutes: allocs.filter((y) => y.lineId === al.lineId).reduce((s, y) => s + y.minutes, 0) }));
    await prisma.quotation.create({
      data: {
        reference: `${x.e.reference}-Q1`, enquiryId: x.e.id, verdictId: x.v.id, version: 1, priceUsd: x.e.targetPricePerPc, floorUsd: x.v.floorUsd, shipmentDate: x.e.shipmentDate,
        status, buyerResponse: status === "CONFIRMED" ? "ACCEPTED" : "PENDING", closedAt: status === "CONFIRMED" ? new Date() : null,
        validUntil: allocs[0]?.expiresAt ?? addDays(new Date(), 7), smv: calc.smv, fxRateValue: status === "ISSUED" ? Number(calc.fxRateValue) * 0.95 : calc.fxRateValue, createdByName: merch.name,
        snapshot: { assumptions: x.v.assumptions, costLines: calc.lines, costInputs: calc.inputs, lines, heldMinutes: lines.reduce((s, l) => s + l.minutes, 0) },
      },
    });
  }

  // an enquiry nobody has answered for a few days
  await prisma.enquiry.update({ where: { reference: "ENQ-2027-0041" }, data: { createdAt: addDays(new Date(), -5) } });
}
