// "Post-Commitment Variance Review and Efficiency Learning Loop" - one order.
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission, roleCan } from "@/lib/rbac";
import { addDays, today, toISODay } from "@/lib/dates";
import { PageHeader } from "@/modules/common/components/Field";
import ActionForm from "@/modules/module3/shared/ActionForm";
import { Card, Strip, Table, money } from "@/modules/module3/shared/ui";
import { listOrders, mainCause } from "@/modules/module3/variance/service";
import { applyEfficiencyAction, saveActualsAction } from "@/modules/module3/variance/actions";

const signed = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(1)}%`;

export default async function VarianceOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("reports.run");
  const { id } = await params;
  const [o] = await listOrders(id);
  if (!o) notFound();
  const canWrite = roleCan(user.role, "variance.write");
  const s = o.style_, e = o.economics;

  return (
    <div className="og-stack-16">
      <PageHeader title="Post-Commitment Variance Review and Efficiency Learning Loop" sub={`${o.reference}, ${o.buyerName}, ${o.style}${o.quotation ? `, confirmed on ${o.quotation}` : ""}.`} actions={<Link className="og-btn og-btn--secondary" href="/variance">All confirmed orders</Link>} />
      {e && <Strip tone={e.lossMaking ? "crit" : "info"} title={e.lossMaking ? "Loss-making order" : "Profit per piece"}>
        Planned {money(e.plannedProfit)}, achieved {money(e.actualProfit)}. Main cause: {mainCause(o)}. Price override {money(e.effects.override)}, SMV {money(e.effects.smv)}, efficiency {money(e.effects.efficiency)}.
        {o.override && <> Override by {o.override.by}: &quot;{o.override.reason}&quot;.</>}
      </Strip>}
      {s && <Card title="Variance for the style">
        <dl className="og-kv">
          <dt>SMV assumed / achieved</dt><dd>{s.assumedSmv.toFixed(2)} / {s.actualSmv.toFixed(2)} ({signed(((s.actualSmv - s.assumedSmv) / s.assumedSmv) * 100)})</dd>
          <dt>Efficiency assumed / achieved</dt><dd>{s.assumedEff.toFixed(1)}% / {s.actualEff.toFixed(1)}% ({signed(((s.actualEff - s.assumedEff) / s.assumedEff) * 100)})</dd>
        </dl>
      </Card>}
      <Card title="Variance per line">
        <Table columns={["Line", "Committed min", "SMV assumed", "SMV achieved", "Efficiency assumed", "Efficiency achieved"]} empty="This order has no committed line minutes."
          rows={o.lines.map((l) => [l.lineCode, l.minutes.toLocaleString(), l.assumedSmv.toFixed(2), l.actualSmv === null ? "Not recorded" : `${l.actualSmv.toFixed(2)} (${signed(l.smvDiffPct!)})`, `${l.assumedEff}%`, l.actualEff === null ? "Not recorded" : `${l.actualEff}% (${signed(l.effDiffPct!)})`])} />
      </Card>
      {canWrite && o.lines.length > 0 && <Card title="Record achieved values">
        <ActionForm action={saveActualsAction.bind(null, id)} submit="Save actuals">
          {o.lines.map((l) => (
            <fieldset key={l.lineId} className="og-panel og-inline-form"><legend className="og-strong">{l.lineCode} {l.lineName}</legend>
              <label>SMV <input className="og-input" type="number" step="0.01" min="0.01" name={`smv_${l.lineId}`} defaultValue={l.actualSmv ?? ""} /></label>
              <label>Efficiency % <input className="og-input" type="number" step="0.1" min="2" max="100" name={`eff_${l.lineId}`} defaultValue={l.actualEff ?? ""} /></label>
              <label>Note <input className="og-input" name={`note_${l.lineId}`} maxLength={300} defaultValue={l.note} /></label>
            </fieldset>
          ))}
        </ActionForm>
      </Card>}
      {canWrite && <Card title="Update the line efficiency profile">
        {!o.recorded && <p className="og-small og-muted">Record achieved values first.</p>}
        {o.lines.filter((l) => l.actualEff !== null).map((l) => (
          <ActionForm key={l.lineId} inline action={applyEfficiencyAction.bind(null, id, l.lineId)} submit={`Update ${l.lineCode}`} variant="secondary">
            <span><strong>{l.lineCode}</strong> now {l.currentEff}%</span>
            <input className="og-input" type="number" step="0.1" min="2" max="100" name="efficiencyPct" defaultValue={l.actualEff!} aria-label={`New efficiency for ${l.lineCode}`} />
            <input className="og-input" type="date" name="effectiveFrom" min={toISODay(today())} defaultValue={toISODay(addDays(today(), 1))} aria-label={`Effective date for ${l.lineCode}`} />
          </ActionForm>
        ))}
        <p className="og-small og-muted">The new value applies to later estimates only. Past estimates keep what they used.</p>
      </Card>}
      {!canWrite && <p className="og-small og-muted">Only an industrial engineer records actual values and updates line profiles.</p>}
    </div>
  );
}
