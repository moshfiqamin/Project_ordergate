"use server";
// =============================================================================
// MODULE 1 / FEATURE 1 - Create and manage buyer enquiries (write side).
// Every action follows the same safe order:
//   1. requirePermission  (who may do this?  - checked on the SERVER)
//   2. Zod parse          (is the input valid?)
//   3. one DB transaction (change + audit log together, or neither)
//   4. revalidatePath     (refresh the pages that show this data)
// =============================================================================
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { writeAudit } from "@/lib/audit";
import { AppError, toFailure, type ActionResult } from "@/lib/errors";
import { parseDay, today } from "@/lib/dates";
import { enquirySchema } from "./schema";
import { nextReference } from "./queries";
import { refreshDerivedForEnquiry } from "@/modules/module1/consumption-basis/derive";

export async function saveEnquiryAction(raw: unknown): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await requirePermission("enquiry.write");
    const v = enquirySchema.parse(raw);
    const ship = parseDay(v.shipmentDate)!;
    const cells = v.cells.map((c) => ({ colour: c.colour.trim(), size: c.size.trim().toUpperCase(), quantity: c.quantity }));

    const style = await prisma.style.findUnique({ where: { id: v.styleId } });
    if (!style) throw new AppError("That style no longer exists.", "VALIDATION", { styleId: "Choose a garment style" });

    const id = await prisma.$transaction(async (tx) => {
      if (v.id) {
        // ---- UPDATE ----
        const before = await tx.enquiry.findUnique({ where: { id: v.id }, include: { breakdown: true } });
        if (!before) throw new AppError("Enquiry not found.", "NOT_FOUND");
        if (before.status === "CONFIRMED" || before.status === "LOST") {
          throw new AppError(`A ${before.status.toLowerCase()} enquiry can no longer be edited.`, "CONFLICT");
        }
        if (ship.getTime() !== before.shipmentDate.getTime() && ship < today()) {
          throw new AppError("Shipment date cannot be in the past.", "VALIDATION", { shipmentDate: "Shipment date cannot be in the past" });
        }
        // the reference is issued on first save and never changes
        await tx.enquiryBreakdown.deleteMany({ where: { enquiryId: v.id } });
        await tx.enquiry.update({
          where: { id: v.id },
          data: { buyerName: v.buyerName, styleId: v.styleId, quantity: v.quantity, targetPricePerPc: v.targetPricePerPc, shipmentDate: ship, breakdown: { create: cells } },
        });
        // quantity / ship date feed the bulletin minutes and the fabric date, so re-derive them
        await refreshDerivedForEnquiry(tx, v.id);
        await writeAudit(tx, user, {
          action: "enquiry.update", entity: "Enquiry", entityId: v.id,
          before: { buyerName: before.buyerName, quantity: before.quantity, price: Number(before.targetPricePerPc), ship: before.shipmentDate.toISOString().slice(0, 10) },
          after: { buyerName: v.buyerName, quantity: v.quantity, price: v.targetPricePerPc, ship: v.shipmentDate },
        });
        return v.id;
      }
      // ---- CREATE ----
      if (ship < today()) throw new AppError("Shipment date cannot be in the past.", "VALIDATION", { shipmentDate: "Shipment date cannot be in the past" });
      const reference = (v.reference?.trim() || (await nextReference())).toUpperCase();
      const created = await tx.enquiry.create({
        data: { reference, buyerName: v.buyerName, styleId: v.styleId, quantity: v.quantity, targetPricePerPc: v.targetPricePerPc, shipmentDate: ship, createdById: user.id, breakdown: { create: cells } },
      });
      await writeAudit(tx, user, { action: "enquiry.create", entity: "Enquiry", entityId: created.id, after: { reference, buyerName: v.buyerName, quantity: v.quantity } });
      return created.id;
    });

    revalidatePath("/enquiries");
    revalidatePath(`/enquiries/${id}`);
    return { ok: true, data: { id }, message: v.id ? "Enquiry updated" : "Enquiry created" };
  } catch (e) {
    // a duplicate reference trips the DB unique index -> show it on the reference field
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { ok: false, error: "That enquiry reference already exists. It must be unique within the factory.", fieldErrors: { reference: "Already used by another enquiry" } };
    }
    return toFailure(e);
  }
}
