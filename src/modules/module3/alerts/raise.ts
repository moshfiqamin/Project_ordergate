// Create an alert unless the same unresolved event already has one (partial unique index in the DB).
import type { Tx } from "@/lib/prisma";

export type NewAlert = { type: "HOLD_EXPIRING" | "UNANSWERED" | "FX_DRIFT" | "OVERRIDE"; eventKey: string; enquiryId?: string; title: string; body: string; recipients: string[] };

export async function raiseAlert(tx: Tx, a: NewAlert) {
  // skipDuplicates = ON CONFLICT DO NOTHING, so two scans at once cannot create a repeat
  const open = await tx.alert.findFirst({ where: { eventKey: a.eventKey, resolvedAt: null } });
  if (!open) await tx.alert.createMany({ data: [{ ...a, recipients: [...new Set(a.recipients)] }], skipDuplicates: true });
}

export const commercialEmails = async (tx: Tx) => (await tx.user.findMany({ where: { role: "COMMERCIAL_MANAGER", active: true }, select: { email: true } })).map((u) => u.email);
