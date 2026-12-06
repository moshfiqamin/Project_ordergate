"use server";
// =============================================================================
// MODULE 1 / FEATURE 3 - Save the style operation bulletin.
//   * only Industrial Engineers (permission "bulletin.write")
//   * SMVs come from the LIBRARY version in force today, snapshotted onto each line
//     (smvVersionId) so the estimate stays reproducible even after the library changes
//   * total SMV per piece and total production minutes are computed here, on the server
//   * saving re-derives the fabric in-house date (it depends on the required minutes)
// =============================================================================
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { AppError, toFailure, type ActionResult } from "@/lib/errors";
import { today } from "@/lib/dates";
import { currentVersions } from "@/modules/module1/operation-library/resolve";
import { refreshDerivedForEnquiry } from "@/modules/module1/consumption-basis/derive";
import { totalMinutes, totalSmv } from "./calc";
import { bulletinSchema } from "./schema";

export async function saveBulletinAction(raw: unknown): Promise<ActionResult<{ totalSmv: number; totalMinutes: number }>> {
  try {
    const user = await requirePermission("bulletin.write");
    const v = bulletinSchema.parse(raw);
    const result = await prisma.$transaction(async (tx) => {
      const enquiry = await tx.enquiry.findUnique({ where: { id: v.enquiryId }, include: { bulletin: { include: { operations: true } } } });
      if (!enquiry) throw new AppError("Enquiry not found.", "NOT_FOUND");
      if (enquiry.status === "CONFIRMED" || enquiry.status === "LOST") throw new AppError("A confirmed or lost enquiry's bulletin is locked.", "CONFLICT");

      const libIds = v.lines.flatMap((l) => (l.kind === "library" ? [l.operationId] : []));
      const keptLines = v.lines.flatMap((l) => (l.kind === "existing" ? [enquiry.bulletin?.operations.find((o) => o.id === l.id)] : []));
      const repriceIds = v.repriceAll ? keptLines.flatMap((k) => (k?.operationId ? [k.operationId] : [])) : [];
      const versions = await currentVersions(tx, [...libIds, ...repriceIds], today());
      const libOps = await tx.operation.findMany({ where: { id: { in: libIds } } });

      const built = v.lines.map((l, i) => {
        if (l.kind === "library") {
          const op = libOps.find((o) => o.id === l.operationId);
          const ver = versions.get(l.operationId);
          if (!op || !ver) throw new AppError("An operation in the list no longer has a valid SMV.", "VALIDATION");
          if (!op.active) throw new AppError(`${op.name} is deactivated and cannot be added to a new bulletin.`, "VALIDATION");
          return { sequence: i + 1, operationId: op.id, smvVersionId: ver.id, code: op.code, name: op.name, machineType: op.machineType, category: op.category, smv: Number(ver.smv), isCustom: false };
        }
        if (l.kind === "existing") {
          const k = enquiry.bulletin?.operations.find((o) => o.id === l.id);
          if (!k) throw new AppError("A bulletin line was removed by someone else. Reload the page.", "CONFLICT");
          const ver = v.repriceAll && k.operationId ? versions.get(k.operationId) : undefined;
          return { sequence: i + 1, operationId: k.operationId, smvVersionId: ver?.id ?? k.smvVersionId, code: k.code, name: k.name, machineType: k.machineType, category: k.category, smv: ver ? Number(ver.smv) : Number(k.smv), isCustom: k.isCustom };
        }
        return { sequence: i + 1, operationId: null, smvVersionId: null, code: `LOCAL-${String(i + 1).padStart(3, "0")}`, name: l.name, machineType: l.machineType, category: l.category, smv: l.smv, isCustom: true };
      });

      const smv = totalSmv(built);
      const mins = totalMinutes(smv, enquiry.quantity);
      if (enquiry.bulletin) await tx.bulletinOperation.deleteMany({ where: { bulletinId: enquiry.bulletin.id } });
      const bulletin = await tx.bulletin.upsert({
        where: { enquiryId: enquiry.id },
        create: { enquiryId: enquiry.id, totalSmv: smv, totalMinutes: mins, updatedById: user.id, operations: { create: built } },
        update: { totalSmv: smv, totalMinutes: mins, updatedById: user.id, operations: { create: built } },
      });
      await refreshDerivedForEnquiry(tx, enquiry.id);
      await writeAudit(tx, user, {
        action: enquiry.bulletin ? "bulletin.update" : "bulletin.create", entity: "Bulletin", entityId: bulletin.id,
        before: enquiry.bulletin ? { totalSmv: Number(enquiry.bulletin.totalSmv), operations: enquiry.bulletin.operations.length } : undefined,
        after: { totalSmv: smv, totalMinutes: mins, operations: built.length },
      });
      return { totalSmv: smv, totalMinutes: mins };
    });
    revalidatePath(`/enquiries/${v.enquiryId}`);
    revalidatePath(`/enquiries/${v.enquiryId}/bulletin`);
    return { ok: true, data: result, message: "Bulletin saved" };
  } catch (e) {
    return toFailure(e);
  }
}
