// Which SMV version applies on a given day? The one whose period [effectiveFrom, effectiveTo)
// contains the day. Shared by the bulletin builder and the seed. No "server-only".
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type Db = Prisma.TransactionClient | typeof prisma;

export async function currentVersions(db: Db, operationIds: string[], day: Date) {
  const rows = await db.operationSmvVersion.findMany({
    where: {
      operationId: { in: operationIds },
      effectiveFrom: { lte: day },
      OR: [{ effectiveTo: null }, { effectiveTo: { gt: day } }],
    },
  });
  return new Map(rows.map((r) => [r.operationId, r]));
}
