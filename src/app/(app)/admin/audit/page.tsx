// COMMON WORKFLOW 3 - audit trail: who did what, when, and (for decisions) why.
import { redirect } from "next/navigation";
import { requireUser, roleCan } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/modules/common/components/Field";

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requireUser();
  if (!roleCan(user.role, "audit.read")) redirect("/");
  const { q } = await searchParams;
  const rows = await prisma.auditLog.findMany({ where: q ? { OR: [{ action: { contains: q, mode: "insensitive" } }, { actorName: { contains: q, mode: "insensitive" } }, { entity: { contains: q, mode: "insensitive" } }] } : {}, orderBy: { createdAt: "desc" }, take: 100 });
  const json = (v: unknown) => (v ? JSON.stringify(v) : "");
  return (
    <div className="og-stack-16">
      <PageHeader title="Audit trail" sub="Every important change with its actor, time, action and details. Showing the latest 100." />
      <form className="og-row"><input name="q" defaultValue={q} className="og-input" style={{ width: 280 }} placeholder="Filter by action, person or entity" /><button className="og-btn og-btn--secondary">Filter</button></form>
      <div className="og-table-wrap" style={{ overflowX: "auto" }}><table className="og-table">
        <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Entity</th><th>Before</th><th>After</th><th>Reason</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id}><td style={{ whiteSpace: "nowrap" }}>{r.createdAt.toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })}</td><td>{r.actorName}<div className="og-cap og-faint">{r.actorRole.toLowerCase().replaceAll("_", " ")}</div></td>
            <td><span className="og-code">{r.action}</span></td><td>{r.entity}</td>
            <td className="og-mono og-cap" style={{ maxWidth: 220, wordBreak: "break-word" }}>{json(r.before)}</td><td className="og-mono og-cap" style={{ maxWidth: 220, wordBreak: "break-word" }}>{json(r.after)}</td><td>{r.reason}</td></tr>
        ))}{rows.length === 0 && <tr><td colSpan={7} className="og-small og-muted" style={{ padding: 20 }}>Nothing recorded yet.</td></tr>}</tbody></table></div>
    </div>
  );
}
