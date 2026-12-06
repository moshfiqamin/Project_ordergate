// MODULE 2 / FEATURE 2 - validation for calendar exceptions and factory settings.
import { z } from "zod";
import { parseDay } from "@/lib/dates";

const day = z.string().refine((s) => parseDay(s) !== null, "Enter a valid date");
export const EXCEPTION_TYPES = ["HOLIDAY", "EID_SHUTDOWN", "COMPENSATING_DAY", "OVERTIME", "MAINTENANCE"] as const;
export const EXCEPTION_LABEL: Record<(typeof EXCEPTION_TYPES)[number], string> = {
  HOLIDAY: "Government holiday", EID_SHUTDOWN: "Eid shutdown", COMPENSATING_DAY: "Compensating working day", OVERTIME: "Approved overtime", MAINTENANCE: "Line maintenance",
};

export const exceptionSchema = z.object({
  type: z.enum(EXCEPTION_TYPES),
  startDate: day,
  endDate: day,
  lineIds: z.array(z.string()).default([]), // empty = the whole factory
  extraHours: z.coerce.number().optional(),
  reason: z.string().trim().min(3, "Give a reason (it appears in the audit trail)").max(200),
}).superRefine((v, ctx) => {
  if (parseDay(v.startDate) && parseDay(v.endDate) && v.endDate < v.startDate) ctx.addIssue({ code: "custom", path: ["endDate"], message: "End date cannot be before the start date" });
  if (v.type === "MAINTENANCE" && v.lineIds.length === 0) ctx.addIssue({ code: "custom", path: ["lineIds"], message: "Maintenance blocks specific lines. Choose at least one" });
  if (v.type === "OVERTIME" && !(Number(v.extraHours) > 0 && Number(v.extraHours) <= 8)) ctx.addIssue({ code: "custom", path: ["extraHours"], message: "Extra hours must be between 0.5 and 8" });
});

export const settingsSchema = z.object({
  weeklyOffDays: z.array(z.number().int().min(0).max(6)).max(3, "At most three weekly off days"),
  bookingDays: z.coerce.number().int().min(0).max(30),
  packingDays: z.coerce.number().int().min(0).max(30),
  finishingDays: z.coerce.number().int().min(0).max(30),
  cuttingDays: z.coerce.number().int().min(0).max(30),
  fabricBufferDays: z.coerce.number().int().min(0).max(30),
  holdValidityDays: z.coerce.number().int().min(1).max(60),
});

export type ExceptionInput = z.input<typeof exceptionSchema>;
export type SettingsInput = z.input<typeof settingsSchema>;
