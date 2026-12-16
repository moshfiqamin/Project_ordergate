// "Manage Capacity Holds, Confirmation and Expiry": automatic release. Idempotent, so it is safe to run
// on page loads and from the cron route. Releases holds that are past their validity or belong to a
// lost enquiry, and returns the enquiry to OPEN when nothing else is live.
import { prisma } from "@/lib/prisma";

export async function expireHolds(now = new Date()) {
  const dead = { status: "HELD" as const, OR: [{ expiresAt: { lte: now } }, { enquiry: { status: "LOST" as const } }] };
  const [allocs, quotes] = await Promise.all([
    prisma.capacityAllocation.findMany({ where: dead, select: { enquiryId: true }, distinct: ["enquiryId"] }),
    prisma.quotation.findMany({ where: { status: "ISSUED", OR: [{ validUntil: { lte: now } }, { enquiry: { status: "LOST" } }] }, select: { enquiryId: true } }),
  ]);
  const ids = [...new Set([...allocs, ...quotes].map((r) => r.enquiryId))];
  for (const enquiryId of ids) {
    await prisma.$transaction(async (tx) => {
      const e = await tx.enquiry.findUniqueOrThrow({ where: { id: enquiryId } });
      const lost = e.status === "LOST";
      const a = await tx.capacityAllocation.updateMany({ where: { enquiryId, status: "HELD", ...(lost ? {} : { expiresAt: { lte: now } }) }, data: { status: "RELEASED" } });
      const q = await tx.quotation.updateMany({ where: { enquiryId, status: "ISSUED", ...(lost ? {} : { validUntil: { lte: now } }) }, data: { status: lost ? "LOST" : "EXPIRED", closedAt: now } });
      if (!a.count && !q.count) return; // another request got there first
      const live = (await tx.capacityAllocation.count({ where: { enquiryId, status: { in: ["HELD", "COMMITTED"] } } })) + (await tx.quotation.count({ where: { enquiryId, status: "ISSUED" } }));
      if (!live) await tx.enquiry.updateMany({ where: { id: enquiryId, status: "QUOTED" }, data: { status: "OPEN" } });
      await tx.auditLog.create({ data: { actorName: "System", actorRole: "SYSTEM", action: lost ? "capacity.release.lost" : "capacity.hold.expired", entity: "Enquiry", entityId: enquiryId, after: { rows: a.count } } });
    });
  }
  return ids.length;
}
