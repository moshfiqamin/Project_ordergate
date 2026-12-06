// MODULE 2 / FEATURE 1 - validation for production lines and efficiency revisions.
import { z } from "zod";
import { parseDay } from "@/lib/dates";

const day = z.string().refine((s) => parseDay(s) !== null, "Enter a valid date");
const int = (m: string) => z.coerce.number({ invalid_type_error: m }).int("Whole numbers only");

export const lineMasterSchema = z.object({
  name: z.string().trim().min(2, "Enter the line name").max(40),
  operatorCount: int("Enter the operator count").positive("Must be above zero").max(500),
  hoursPerDay: z.coerce.number({ invalid_type_error: "Enter the working hours" }).positive("Must be above zero").max(24, "At most 24 hours"),
  categories: z.array(z.string().trim().min(1)).min(1, "Choose at least one garment category"),
  floorNote: z.string().trim().max(80).optional(),
});

export const efficiencySchema = z.object({
  efficiencyPct: z.coerce.number({ invalid_type_error: "Enter the efficiency" }).gt(0, "Must be above zero").max(100, "At most 100%"),
  effectiveFrom: day,
  reason: z.string().trim().max(200).optional(),
});

export const createLineSchema = lineMasterSchema.merge(efficiencySchema).extend({
  code: z.string().trim().toUpperCase().regex(/^LN-\d{2,3}$/, "Use the format LN-07"),
});
export const updateLineSchema = lineMasterSchema.extend({ id: z.string(), active: z.boolean() });
export const addEfficiencySchema = efficiencySchema.extend({ lineId: z.string() });

export type CreateLineInput = z.input<typeof createLineSchema>;
export type UpdateLineInput = z.input<typeof updateLineSchema>;
export type AddEfficiencyInput = z.input<typeof addEfficiencySchema>;
