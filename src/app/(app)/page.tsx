// Dashboard: a live snapshot built straight from the database. Read-only.
import Link from "next/link";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { requireUser, ROLE_LABEL } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { fmtDay, today, addDays } from "@/lib/dates";
import { PageHeader } from "@/modules/common/components/Field";
import { getFreeCapacity } from "@/modules/module2/capacity-netting/queries";
import { STATUS_BADGE } from "@/modules/module1/enquiries/labels";

export default async function Dashboard() {
  const user = await requireUser();
  const t = today();
  const [openCount, lineCount, recent, nextClosures, cap] = await Promise.all([
    prisma.enquiry.count({ where: { status: { in: ["OPEN", "QUOTED"] } } }),
    prisma.productionLine.count({ where: { active: true } }),
    prisma.enquiry.findMany({ orderBy: { createdAt: "desc" }, take: 5, include: { style: true } }),
    prisma.calendarException.findMany({ where: { revokedAt: null, endDate: { gte: t } }, orderBy: { startDate: "asc" }, take: 4 }),
    getFreeCapacity(t, addDays(t, 6 * 7)),
  ]);
  const freeTotal = cap.rows.reduce((s, r) => s + r.free, 0);
  const heldTotal = cap.rows.reduce((s, r) => s + r.held, 0);

  return (
    <div className="og-stack-20">
      <PageHeader title={`Good day, ${user.name.split(" ")[0]}`} sub={`Signed in as ${ROLE_LABEL[user.role]}. Here is where the factory stands today, ${fmtDay(t)}.`} />
      <div className="grid-4">
        <div className="og-tile"><span className="og-tile-label">Open enquiries</span><span className="og-figure">{openCount}</span><span className="og-cap og-faint">Open or quoted, not yet decided</span></div>
        <div className="og-tile"><span className="og-tile-label">Active sewing lines</span><span className="og-figure">{lineCount}</span><span className="og-cap og-faint">Eligible for capacity planning</span></div>
        <div className="og-tile"><span className="og-tile-label">Free minutes, next 6 weeks</span><span className="og-figure">{freeTotal.toLocaleString()}</span><span className="og-cap og-faint">After committed and held orders</span></div>
        <div className="og-tile"><span className="og-tile-label">Minutes on hold</span><span className="og-figure">{heldTotal.toLocaleString()}</span><span className="og-cap og-faint">Tentative, against quotations</span></div>
      </div>
      <div className="grid-2-1">
        <div className="og-card">
          <div className="og-card-head"><h2 className="og-h3">Latest enquiries</h2><div className="og-card-tools"><Link className="og-btn og-btn--ghost og-btn--sm" href="/enquiries">View all <ArrowRight /></Link></div></div>
          <table className="og-table">
            <thead><tr><th>Reference</th><th>Buyer</th><th>Style</th><th className="num">Qty</th><th>Ship</th><th>Status</th></tr></thead>
            <tbody>
              {recent.map((e) => (
                <tr key={e.id}>
                  <td><Link className="og-mono og-strong" href={`/enquiries/${e.id}`}>{e.reference}</Link></td>
                  <td>{e.buyerName}</td><td>{e.style.code}</td><td className="num">{e.quantity.toLocaleString()}</td><td>{fmtDay(e.shipmentDate)}</td>
                  <td><span className={`og-badge ${STATUS_BADGE[e.status]}`}>{e.status.toLowerCase()}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="og-card">
          <div className="og-card-head"><h2 className="og-h3">Calendar ahead</h2></div>
          <div className="og-card-body og-stack-12">
            {nextClosures.length === 0 && <p className="og-small og-muted">No exceptions on the calendar.</p>}
            {nextClosures.map((c) => (
              <div key={c.id} className="og-row-12">
                <span className="og-badge og-badge--neutral og-badge--bare">{c.type.replace("_", " ").toLowerCase()}</span>
                <div><div className="og-small og-strong">{fmtDay(c.startDate)}{c.endDate > c.startDate ? ` to ${fmtDay(c.endDate)}` : ""}</div><div className="og-cap og-faint">{c.reason}</div></div>
              </div>
            ))}
            <Link href="/calendar" className="og-btn og-btn--secondary og-btn--sm" style={{ justifySelf: "start" }}>Open capacity calendar</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
