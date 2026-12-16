"use server";
import { requirePermission } from "@/lib/rbac";
import { AppError, toFailure, type ActionResult } from "@/lib/errors";
import { sheetsReady, writeSheet } from "@/lib/google";
import { buildReport } from "./service";

export async function exportToSheetsAction(type: string, from: string, to: string): Promise<ActionResult> {
  try {
    await requirePermission("reports.run");
    if (!sheetsReady()) throw new AppError("Google Sheets is not connected yet. Use Download CSV.");
    const r = await buildReport({ type, from, to });
    const tab = await writeSheet(r.title, [r.columns, ...r.rows]).catch((e) => { console.error(e); throw new AppError("Google Sheets refused the export. Check the sheet ID and reconnect Google."); });
    return { ok: true, data: undefined, message: `Exported to the sheet tab "${tab}"` };
  } catch (e) {
    return toFailure(e);
  }
}
