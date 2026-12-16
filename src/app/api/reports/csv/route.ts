import { requirePermission } from "@/lib/rbac";
import { buildReport } from "@/modules/module3/reports/service";
import { toCsv } from "@/modules/module3/reports/csv";

export async function GET(req: Request) {
  try {
    await requirePermission("reports.run");
  } catch {
    return new Response("Not permitted", { status: 403 });
  }
  const r = await buildReport(Object.fromEntries(new URL(req.url).searchParams));
  return new Response("﻿" + toCsv([r.columns, ...r.rows]), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="ordergate-${r.type}-${r.from}-to-${r.to}.csv"` } });
}
