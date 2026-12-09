// MODULE 3 / FEATURE 1 - validation for cost rate cards.
import { z } from "zod";
import { parseDay } from "@/lib/dates";
import { pctProblem } from "./calc";

const num = (m: string) => z.coerce.number({ invalid_type_error: m });
const day = z.string().refine((s) => parseDay(s) !== null, "Enter a valid date");

export const rateCardSchema = z
  .object({
    effectiveFrom: day,
    costMinuteRate: num("Enter the cost minute rate").positive("Must be above zero").max(10_000),
    overheadRatePerMin: num("Enter the overhead rate").min(0, "Cannot be negative").max(10_000),
    commissionPct: num("Enter the commission").min(0, "Cannot be negative").max(99.99),
    freightPerPc: num("Enter the freight").min(0, "Cannot be negative").max(100_000),
    freightCurrency: z.enum(["BDT", "USD"]),
    minMarginPct: num("Enter the minimum margin").min(0, "Cannot be negative").max(99.99),
    note: z.string().trim().max(200).optional(),
  })
  // commission and margin are both % of the price, so together they must stay below 100
  .superRefine((v, ctx) => {
    const p = pctProblem(v.commissionPct, v.minMarginPct);
    if (p) ctx.addIssue({ code: "custom", path: ["minMarginPct"], message: p });
  });

export type RateCardInput = z.input<typeof rateCardSchema>;
