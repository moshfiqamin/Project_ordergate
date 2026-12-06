// =============================================================================
// Audit trail (Common workflow #3).
// Call writeAudit(tx, ...) INSIDE the same transaction as the change, so a change and
// its audit record either both happen or neither does.
// =============================================================================
import type { Prisma } from "@prisma/client";
import type { Tx } from "@/lib/prisma";
import type { SessionUser } from "@/lib/rbac";

export async function writeAudit(
  tx: Tx,
  actor: SessionUser,
  entry: {
    action: string; // dotted verb, e.g. "smv.version.create"
    entity: string;
    entityId: string;
    reason?: string;
    before?: Prisma.InputJsonValue;
    after?: Prisma.InputJsonValue;
  },
) {
  await tx.auditLog.create({
    data: {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId,
      reason: entry.reason,
      before: entry.before,
      after: entry.after,
    },
  });
}
