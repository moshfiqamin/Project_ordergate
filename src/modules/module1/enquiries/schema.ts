// =============================================================================
// MODULE 1 / FEATURE 1 - Zod validation for a buyer enquiry.
// Used twice: in the browser form (instant feedback) and again in the server action
// (the real check). No "use server" here so client components may import it.
// =============================================================================
import { z } from "zod";
import { parseDay } from "@/lib/dates";
import { breakdownTotal } from "./calc";

export const cellSchema = z.object({
  colour: z.string().trim().min(1, "Colour is required").max(40),
  size: z.string().trim().min(1, "Size is required").max(12),
  quantity: z.coerce.number({ invalid_type_error: "Enter a number" }).int("Whole pieces only").min(0, "Cannot be negative"),
});

export const enquirySchema = z
  .object({
    id: z.string().optional(), // present when editing
    reference: z.string().trim().max(40).regex(/^[A-Za-z0-9-]*$/, "Letters, digits and dashes only").optional(),
    buyerName: z.string().trim().min(2, "Enter the buyer name").max(120),
    styleId: z.string().min(1, "Choose a garment style"),
    quantity: z.coerce.number({ invalid_type_error: "Enter a quantity" }).int("Whole pieces only").positive("Quantity must be above zero").max(10_000_000),
    targetPricePerPc: z.coerce.number({ invalid_type_error: "Enter a price" }).positive("Price must be above zero").max(10_000),
    shipmentDate: z.string().refine((s) => parseDay(s) !== null, "Enter a valid date"),
    cells: z.array(cellSchema).min(1, "Add at least one size and colour"),
  })
  .superRefine((v, ctx) => {
    // rule 1: no colour/size pair may appear twice
    const seen = new Set<string>();
    for (const c of v.cells) {
      const k = `${c.colour.toLowerCase()}|${c.size.toLowerCase()}`;
      if (seen.has(k)) ctx.addIssue({ code: "custom", path: ["cells"], message: `${c.colour} / ${c.size} appears twice` });
      seen.add(k);
    }
    // rule 2 (spec): combined size and colour quantities must equal the enquiry quantity
    const total = breakdownTotal(v.cells);
    if (total !== v.quantity) {
      ctx.addIssue({
        code: "custom",
        path: ["cells"],
        message: `Size and colour split adds up to ${total.toLocaleString()} but the enquiry quantity is ${v.quantity.toLocaleString()} (${total < v.quantity ? "short" : "over"} by ${Math.abs(v.quantity - total).toLocaleString()}).`,
      });
    }
  });

export type EnquiryInput = z.infer<typeof enquirySchema>;
