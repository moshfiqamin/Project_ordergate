// MODULE 1 / FEATURE 3 - what the browser may send when saving a bulletin.
// NOTE the client never sends an SMV for a library operation: the server looks up the
// version that applies today, so a tampered request cannot invent a value.
import { z } from "zod";

const line = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("existing"), id: z.string() }), // keep a saved line as it was snapshotted
  z.object({ kind: z.literal("library"), operationId: z.string() }),
  z.object({
    kind: z.literal("custom"), // style-specific operation (not in the library)
    name: z.string().trim().min(3, "Name the operation").max(80),
    machineType: z.string().trim().min(2, "Machine type is required").max(60),
    category: z.enum(["CUTTING", "SEWING", "FINISHING"]),
    smv: z.coerce.number().positive("SMV must be greater than zero").max(9999),
  }),
]);

export const bulletinSchema = z.object({
  enquiryId: z.string(),
  repriceAll: z.boolean().default(false), // true = refresh kept lines to today's library SMV
  lines: z.array(line).min(1, "Add at least one operation"),
});
export type BulletinInput = z.input<typeof bulletinSchema>;
