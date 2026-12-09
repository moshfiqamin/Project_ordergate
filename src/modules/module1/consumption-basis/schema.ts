// MODULE 1 / FEATURE 4 - validation for the fabric + trim consumption basis.
import { z } from "zod";

/** Optional price: blank stays null (NOT zero); a typed value must be a non-negative number. */
const priceField = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? null : v),
  z.coerce.number({ invalid_type_error: "Enter a price" }).min(0, "Cannot be negative").max(1_000_000).nullable(),
);

const num = (label: string) => z.coerce.number({ invalid_type_error: `Enter ${label}` });

export const trimSchema = z.object({
  name: z.string().trim().min(2, "Name the trim").max(60),
  unit: z.string().trim().min(1, "Unit").max(12),
  perPiece: num("a quantity").positive("Must be above zero").max(10_000),
  // MODULE 3 input: price per unit. Blank = not priced yet (the price floor will refuse to run).
  unitPrice: priceField,
  priceCurrency: z.enum(["BDT", "USD"]).default("BDT"),
});

export const consumptionSchema = z.object({
  enquiryId: z.string(),
  fabricName: z.string().trim().min(2, "Name the fabric").max(80),
  fabricUnit: z.enum(["PER_PIECE", "PER_DOZEN"]),
  fabricConsumption: num("the consumption").positive("Must be above zero").max(1_000),
  wastagePct: num("the wastage").min(0, "Cannot be negative").max(50, "Above 50% looks like a typo"),
  supplierLeadDays: num("the lead time").int("Whole days").min(0).max(365),
  fabricUnitPrice: priceField,
  fabricPriceCurrency: z.enum(["BDT", "USD"]).default("BDT"),
  trims: z.array(trimSchema).max(40),
});
export type ConsumptionInput = z.input<typeof consumptionSchema>;
