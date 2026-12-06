// MODULE 2 / FEATURE 3 - free capacity per line per week (available - committed - held).
import Link from "next/link";
import { requireUser, roleCan } from "@/lib/rbac";
import { addDays, fmtDay, fmtDayDhaka, fmtShort, today, weekStartSat, toISODay, parseDay } from "@/lib/dates";
import { PageHeader } from "@/modules/common/components/Field";
import { getFreeCapacity, listReservations } from "@/modules/module2/capacity-netting/queries";
import ReleaseButton from "@/modules/module2/capacity-netting/components/ReleaseButton";

const WEEKS = 10;

export default async function CapacityPage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const start = weekStartSat(sp.from && parseDay(sp.from) ? parseDay(sp.from)! : today());
  const end = addDays(start, WEEKS * 7 - 1);
  const [cap, reservations] = await Promise.all([getFreeCapacity(start, end), listReservations()]);
  const canAllocate = roleCan(user.role, "capacity.allocate");
  const totals = cap.weeks.map((w) => cap.rows.filter((r) => r.weekStart === w).reduce((s, r) => ({ available: s.available + r.available, free: s.free + r.free }), { available: 0, free: 0 }));
  const over = cap.rows.filter((r) => r.overCommitted);

  return (
    <div className="og-stack-16">
      <PageHeader title="Free capacity" sub="Available minutes minus committed orders and unexpired holds. Two planners cannot commit the same minutes: reservations are locked per line and week."
        actions={<><Link className="og-btn og-btn--secondary og-btn--sm" href={`/capacity?from=${toISODay(addDays(start, -WEEKS * 7))}`}>Earlier</Link><Link className="og-btn og-btn--secondary og-btn--sm" href="/capacity">This week</Link><Link className="og-btn og-btn--secondary og-btn--sm" href={`/capacity?from=${toISODay(addDays(start, WEEKS * 7))}`}>Later</Link></>} />
      {over.length > 0 && <div className="og-strip og-strip--crit"><div className="og-strip-body"><div className="og-strip-title">{over.length} line-week(s) are over-committed</div>Calendar exceptions removed working days after capacity was promised. Review the red cells.</div></div>}
      <div className="og-table-wrap" style={{ overflowX: "auto" }}>
        <table className="og-table">
          <thead><tr><th>Line</th>{cap.weeks.map((w) => <th key={w} className="num">{fmtShort(w)}</th>)}</tr></thead>
          <tbody>
            {cap.lines.map((l) => (
              <tr key={l.id}><td className="og-strong" style={{ whiteSpace: "nowrap" }}>{l.name}</td>
                {cap.weeks.map((w) => {
                  const r = cap.rows.find((x) => x.lineId === l.id && x.weekStart === w)!;
                  const tone = r.overCommitted ? "og-meter--crit" : r.utilisationPct >= 85 ? "og-meter--warn" : "og-meter--good";
                  return (<td key={w} className="num" title={`Available ${r.available.toLocaleString()} · committed ${r.committed.toLocaleString()} · held ${r.held.toLocaleString()}`} style={{ minWidth: 92 }}>
                    <div className="og-strong" style={{ color: r.overCommitted ? "var(--c-crit)" : undefined }}>{r.free.toLocaleString()}</div>
                    <div className={`og-meter ${tone}`} style={{ marginTop: 4 }}><i style={{ width: `${Math.min(100, r.utilisationPct)}%` }} /></div></td>);
                })}</tr>
            ))}
          </tbody>
          <tfoot><tr><td>Total free</td>{totals.map((t, i) => <td key={i} className="num">{t.free.toLocaleString()}</td>)}</tr></tfoot>
        </table>
        <div className="og-table-foot"><div className="og-legend"><span><i style={{ background: "var(--c-good)" }} />Under 85% used</span><span><i style={{ background: "var(--c-warn)" }} />85% or more</span><span><i style={{ background: "var(--c-crit)" }} />Over-committed</span></div></div>
      </div>
      <div className="og-table-wrap">
        <div className="og-card-head"><h2 className="og-h3">Reservations</h2></div>
        <table className="og-table">
          <thead><tr><th>Enquiry</th><th>Status</th><th>Lines</th><th>Weeks</th><th className="num">Minutes</th><th>Expires</th><th /></tr></thead>
          <tbody>
            {reservations.map((r) => (
              <tr key={r.enquiryId}><td><Link className="og-mono og-strong" href={`/enquiries/${r.enquiryId}/feasibility`}>{r.reference}</Link><div className="og-cap og-faint">{r.buyerName}</div></td>
                <td><span className={`og-badge ${r.status === "COMMITTED" ? "og-badge--good" : r.expired ? "og-badge--crit" : "og-badge--warn"}`}>{r.status === "HELD" && r.expired ? "hold expired" : r.status.toLowerCase()}</span></td>
                <td>{r.lines.join(", ")}</td><td>{fmtShort(r.from)} to {fmtDay(r.to)}</td><td className="num">{r.minutes.toLocaleString()}</td><td>{r.expiresAt ? fmtDayDhaka(r.expiresAt) : "n/a"}</td>
                <td className="og-right">{canAllocate && <ReleaseButton enquiryId={r.enquiryId} />}</td></tr>
            ))}
            {reservations.length === 0 && <tr><td colSpan={7} className="og-small og-muted" style={{ padding: 20 }}>No capacity is reserved.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
