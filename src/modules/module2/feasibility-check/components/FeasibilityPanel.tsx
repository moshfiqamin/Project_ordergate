// =============================================================================
// MODULE 2 / FEATURE 4 - the feasibility verdict for ONE enquiry (server component).
// Shows: the binding constraint, the backward timeline from the ship date, free capacity
// per eligible line and week, and the stored history of checks.
// =============================================================================
import Link from "next/link";
import { CheckCircle, XCircle, WarningCircle } from "@phosphor-icons/react/dist/ssr";
import { prisma } from "@/lib/prisma";
import { fmtDay, toISODay } from "@/lib/dates";
import { roleCan, type SessionUser } from "@/lib/rbac";
import { runFeasibility } from "../service";
import FeasibilityActions from "./FeasibilityActions";

const CONSTRAINT_LABEL: Record<string, string> = { NONE: "No binding constraint", CAPACITY: "Free capacity", FABRIC_LEAD_TIME: "Fabric lead time", SHIP_DATE_TOO_SOON: "Ship date too soon", NO_LINES: "No eligible line", NO_BULLETIN: "No bulletin" };

export default async function FeasibilityPanel({ enquiryId, user }: { enquiryId: string; user: SessionUser }) {
  const r = await runFeasibility(prisma, enquiryId);
  if (!r) return <p className="og-muted">Enquiry not found.</p>;
  if (!r.result || !r.input) {
    return (
      <div className="og-strip og-strip--warn"><WarningCircle className="ic" weight="fill" /><div className="og-strip-body">
        <div className="og-strip-title">No bulletin for {r.enquiry.reference}</div>
        <div>The check needs the total production minutes. An Industrial Engineer builds the operation bulletin first. <Link href={`/enquiries/${r.enquiry.id}/bulletin`} style={{ textDecoration: "underline" }}>Open the bulletin</Link></div></div></div>
    );
  }
  const { result, input } = r;
  const [history, reservation] = await Promise.all([
    prisma.feasibilityRun.findMany({ where: { enquiryId }, orderBy: { createdAt: "desc" }, take: 5 }),
    prisma.capacityAllocation.findMany({ where: { enquiryId, status: { in: ["HELD", "COMMITTED"] } } }),
  ]);
  const hasCommit = reservation.some((x) => x.status === "COMMITTED");
  const hasHold = reservation.some((x) => x.status === "HELD");
  const heldUntil = reservation.find((x) => x.status === "HELD")?.expiresAt;
  const tone = result.feasible ? "good" : result.constraint === "CAPACITY" ? "warn" : "crit";
  const Icon = result.feasible ? CheckCircle : result.constraint === "CAPACITY" ? WarningCircle : XCircle;
  const pct = input.requiredMinutes > 0 ? Math.min(100, Math.round((result.windowFreeMinutes / input.requiredMinutes) * 100)) : 0;
  // week table: group by week, one column per eligible line
  const weekStarts = [...new Set(result.weeks.map((w) => w.weekStart))].sort();

  return (
    <div className="og-stack-16">
      <div className={`og-verdict og-verdict--${tone}`}>
        <div className="og-verdict-ic"><Icon weight="fill" /></div>
        <div>
          <h2 className="og-verdict-t">{result.feasible ? "A feasible production window exists" : `Not feasible: ${CONSTRAINT_LABEL[result.constraint]} closes the window`}</h2>
          <p className="og-verdict-s">{result.headline}</p>
        </div>
      </div>
      <FeasibilityActions enquiryId={enquiryId} feasible={result.feasible} canAllocate={roleCan(user.role, "capacity.allocate")} hasHold={hasHold} hasCommit={hasCommit} />
      {(hasHold || hasCommit) && (
        <div className="og-strip og-strip--info"><div className="og-strip-body">
          {hasCommit ? <>This enquiry has <strong>committed</strong> capacity ({reservation.filter((x) => x.status === "COMMITTED").reduce((s, x) => s + x.minutes, 0).toLocaleString()} min).</> : <>A tentative <strong>hold</strong> of {reservation.reduce((s, x) => s + x.minutes, 0).toLocaleString()} min is in place{heldUntil ? `, expiring ${fmtDay(heldUntil)}` : ""}.</>}
          {" "}The numbers below ignore this enquiry&apos;s own reservation so you see the true free capacity.</div></div>
      )}

      <div className="grid-2-1">
        <div className="og-stack-16">
          <div className="og-card">
            <div className="og-card-head"><h3 className="og-h3">Backward schedule</h3><span className="og-badge og-badge--neutral og-badge--bare">From ship date to today</span></div>
            <div className="og-card-body og-timeline">
              {result.timeline.map((s, i) => (
                <div key={s.key} className={`og-tl-item${i === 0 ? " is-current" : ""}`}><span className="og-tl-dot" />
                  <div className="og-tl-body"><div className="og-small og-strong">{s.label}</div><div className="og-cap og-faint og-mono">{fmtDay(s.date)}</div></div></div>
              ))}
            </div>
          </div>
          {weekStarts.length > 0 && (
            <div className="og-table-wrap" style={{ overflowX: "auto" }}>
              <div className="og-card-head"><h3 className="og-h3">Free capacity in the window</h3><span className="og-cap og-faint">minutes, by line and week</span></div>
              <table className="og-table">
                <thead><tr><th>Week starting</th>{r.eligibleLines.map((l) => <th key={l.id} className="num">{l.name}</th>)}</tr></thead>
                <tbody>{weekStarts.map((w) => (
                  <tr key={w}><td>{fmtDay(w)}</td>{r.eligibleLines.map((l) => { const c = result.weeks.find((x) => x.weekStart === w && x.lineId === l.id); return <td key={l.id} className="num">{c ? <><strong>{c.freeMinutes.toLocaleString()}</strong><span className="og-faint"> / {c.availableMinutes.toLocaleString()}</span></> : "-"}</td>; })}</tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>
        <div className="og-stack-16">
          <div className="og-card"><div className="og-card-head"><h3 className="og-h3">Required vs free</h3></div><div className="og-card-body og-stack-12">
            <div className="meter-row"><span className="og-small og-muted">Minutes needed</span><span className="og-small og-strong og-num">{input.requiredMinutes.toLocaleString()}</span></div>
            <div className="meter-row"><span className="og-small og-muted">Free in window</span><span className="og-small og-strong og-num">{result.windowFreeMinutes.toLocaleString()}</span><div className={`og-meter ${result.feasible ? "og-meter--good" : "og-meter--crit"}`}><i style={{ width: `${pct}%` }} /></div></div>
            {result.shortfallMinutes > 0 && <div className="og-err">Short by {result.shortfallMinutes.toLocaleString()} min</div>}
            <hr className="og-rule" />
            <dl className="og-kv">
              <dt>Ship date</dt><dd>{fmtDay(r.enquiry.shipmentDate)}</dd>
              <dt>Latest sewing start</dt><dd>{result.latestStart ? fmtDay(result.latestStart) : "n/a"}</dd>
              <dt>Fabric in-house by</dt><dd>{result.latestFabricInhouse ? fmtDay(result.latestFabricInhouse) : "n/a"}</dd>
              <dt>Slack</dt><dd>{result.slackDays !== null ? `${result.slackDays} days` : "n/a"}</dd>
              <dt>Supplier lead time</dt><dd>{input.supplierLeadDays} days{r.hasConsumption ? "" : " (not recorded)"}</dd>
              <dt>Eligible lines</dt><dd>{r.eligibleLines.map((l) => l.code).join(", ") || "none"}</dd>
            </dl>
          </div></div>
          <div className="og-card"><div className="og-card-head"><h3 className="og-h3">Recorded checks</h3></div><div className="og-card-body og-stack-12">
            {history.length === 0 && <p className="og-small og-muted">No checks recorded yet.</p>}
            {history.map((h) => (<div key={h.id} className="og-row-12"><span className={`og-badge ${h.feasible ? "og-badge--good" : "og-badge--crit"}`}>{h.feasible ? "feasible" : h.constraint.replaceAll("_", " ").toLowerCase()}</span><div><div className="og-small">{fmtDay(h.runOn)} · {h.createdByName}</div><div className="og-cap og-faint">{h.requiredMinutes.toLocaleString()} needed, {h.availableMinutes.toLocaleString()} free</div></div></div>))}
          </div></div>
        </div>
      </div>
    </div>
  );
}
void toISODay;
