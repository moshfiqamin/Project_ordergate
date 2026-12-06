// MODULE 1 / FEATURE 2 - validation for the operation + SMV library.
import { z } from "zod";
import { parseDay } from "@/lib/dates";

const day = z.string().refine((s) => parseDay(s) !== null, "Enter a valid date");
// SMV must be strictly positive (spec). Max 4 decimals to match the DB column Decimal(8,4).
const smv = z.coerce.number({ invalid_type_error: "Enter the SMV" }).positive("SMV must be greater than zero").max(9999).refine((n) => Math.round(n * 10000) / 10000 === n, "At most 4 decimal places");

export const CATEGORIES = ["CUTTING", "SEWING", "FINISHING"] as const;

export const newOperationSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z]{3}-\d{3}$/, "Use the format SEW-110"),
  name: z.string().trim().min(3, "Enter the operation name").max(80),
  category: z.enum(CATEGORIES),
  machineType: z.string().trim().min(2, "Enter the machine type").max(60),
  garmentCategory: z.string().trim().min(2, "Enter the garment category").max(60),
  description: z.string().trim().max(300).optional(),
  smv,
  effectiveFrom: day,
});

export const operationMetaSchema = z.object({
  id: z.string(),
  name: z.string().trim().min(3, "Enter the operation name").max(80),
  category: z.enum(CATEGORIES),
  machineType: z.string().trim().min(2, "Enter the machine type").max(60),
  garmentCategory: z.string().trim().min(2, "Enter the garment category").max(60),
  description: z.string().trim().max(300).optional(),
});

export const newVersionSchema = z.object({
  operationId: z.string(),
  smv,
  effectiveFrom: day,
  note: z.string().trim().max(200).optional(),
});

export type NewOperationInput = z.input<typeof newOperationSchema>;
export type NewVersionInput = z.input<typeof newVersionSchema>;
export type OperationMetaInput = z.input<typeof operationMetaSchema>;
