// "Produce the Feasibility and Price Verdict" and "Record Decision Overrides with Mandatory Reason".
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission, roleCan } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { fmtDay } from "@/lib/dates";
import { PageHeader } from "@/modules/common/components/Field";
import EnquiryTabs from "@/modules/module1/enquiries/components/EnquiryTabs";
import ActionForm from "@/modules/module3/shared/ActionForm";
import { Card, Strip, Table, money, when } from "@/modules/module3/shared/ui";
import { produceVerdictAction } from "@/modules/module3/verdict/actions";
import { recordOverrideAction } from "@/modules/module3/override/actions";
import { inputsFingerprint } from "@/modules/module3/verdict/service";
import { CONSTRAINT_LABEL, OUTCOME_LABEL } from "@/modules/module3/verdict/calc";

const TONE = { ACCEPT: "good", DECLINE: "crit", COUNTER_DATE: "warn", COUNTER_PRICE: "warn" } as const;
type Assumptions = { smv: number; quantity: number; requiredMinutes: number; windowFreeMinutes: number; supplierLeadDays: number; usdBdt: number; fxStale: boolean; rateCardFrom: string; costMinuteRate: number; overheadRatePerMin: number; commissionPct: number; minMarginPct: number; latestStart: string | null; revisedShipDate: string | null; lines: { code: string; efficiencyPct: number }[] };

export default async function VerdictPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("pricefloor.read");
  const { id } = await params;
  const [enquiry, verdicts, current] = await Promise.all([
    prisma.enquiry.findUnique({ where: { id }, include: { style: true } }),
    prisma.verdict.findMany({ where: { enquiryId: id }, orderBy: { version: "desc" }, include: { overrides: { orderBy: { createdAt: "desc" } } } }),
    inputsFingerprint(prisma, id),
  ]);
  if (!enquiry) notFound();
  const v = verdicts[0];
  const stale = !!v && current.hash !== v.inputsHash;
  const closed = enquiry.status === "CONFIRMED" || enquiry.status === "LOST";
  const a = v?.assumptions as Assumptions | undefined;
  const override = v?.overrides[0];
  const overrides = verdicts.flatMap((x) => x.overrides.map((o) => ({ ...o, v: x.version })));

  return (
    <div className="og-stack-16">
      <PageHeader title="Produce the Feasibility and Price Verdict" sub={`${enquiry.reference}, ${enquiry.buyerName}. Price floor against the target price, and the production window against the shipment date.`} />
      <EnquiryTabs id={id} active="verdict" />
      {!current.g.ok && <Strip tone="warn" title="Not ready yet">{current.g.problems.map((p) => p.text).join(" ")}</Strip>}
      {roleCan(user.role, "verdict.run") && !closed && (
        <ActionForm action={produceVerdictAction.bind(null, id)} submit={v ? "Produce a new verdict" : "Produce verdict"} />
      )}
      {!v && <Strip tone="info">No verdict yet. Calculate the price floor on the <Link href={`/enquiries/${id}/costing`}>Costing tab</Link>, then produce the verdict.</Strip>}
      {v && a && (
        <>
          {stale && !closed && <Strip tone="warn" title="Out of date">The enquiry or its costing changed after this verdict. Recalculate the price floor if asked, then produce a new verdict.</Strip>}
          <div className={`og-verdict og-verdict--${TONE[v.outcome]}`}>
            <div>
              <p className="og-verdict-t">{OUTCOME_LABEL[v.outcome]}</p>
              <p className="og-verdict-s">{v.headline}</p>
              <p className="og-verdict-s"><strong>Constraint:</strong> {CONSTRAINT_LABEL[v.constraint] ?? v.constraint}. Version {v.version}, {v.createdByName}, {when(v.createdAt)}.</p>
              {override && <p className="og-verdict-s"><strong>Overridden to {OUTCOME_LABEL[override.toOutcome]}</strong> by {override.createdByName}.</p>}
            </div>
          </div>
          <div className="grid-2-1">
            <Card title="Assumptions behind this verdict">
              <dl className="og-kv">
                <dt>Price floor / buyer target</dt><dd>{money(v.floorUsd)} / {money(v.targetUsd)}</dd>
                {v.counterPriceUsd && <><dt>Counter price</dt><dd>{money(v.counterPriceUsd)}</dd></>}
                <dt>Requested shipment</dt><dd>{fmtDay(v.shipmentDate)}</dd>
                {v.counterShipDate && <><dt>Revised shipment date</dt><dd>{fmtDay(v.counterShipDate)}</dd></>}
                <dt>Standard minute value</dt><dd>{a.smv.toFixed(2)} min per piece, {a.quantity.toLocaleString()} pieces</dd>
                <dt>Line minutes needed / free in window</dt><dd>{a.requiredMinutes.toLocaleString()} / {a.windowFreeMinutes.toLocaleString()}</dd>
                <dt>Line efficiency</dt><dd>{a.lines.map((l) => `${l.code} ${l.efficiencyPct}%`).join(", ") || "No eligible line"}</dd>
                <dt>Fabric lead time</dt><dd>{a.supplierLeadDays} days</dd>
                <dt>Latest sewing start</dt><dd>{a.latestStart ? fmtDay(a.latestStart) : "No window"}</dd>
                <dt>Rate card from</dt><dd>{fmtDay(a.rateCardFrom)}: BDT {a.costMinuteRate}/min making, BDT {a.overheadRatePerMin}/min overhead</dd>
                <dt>Commission / minimum margin</dt><dd>{a.commissionPct}% / {a.minMarginPct}%</dd>
                <dt>Exchange rate</dt><dd>{a.usdBdt} BDT per USD{a.fxStale ? " (stale)" : ""}</dd>
              </dl>
            </Card>
            <Card title="Next step">
              <p className="og-small">A merchandiser issues the quotation from an accepted or countered verdict.</p>
              <Link className="og-btn og-btn--secondary" href={`/enquiries/${id}/quotations`}>Go to quotations</Link>
            </Card>
          </div>
        </>
      )}
      <Card title="Record Decision Overrides with Mandatory Reason">
        <Table columns={["When", "By", "Verdict", "Changed", "Price", "Reason", "Applies to"]} empty="No override has been recorded."
          rows={overrides.map((o) => [when(o.createdAt), o.createdByName, `v${o.v}`, `${OUTCOME_LABEL[o.fromOutcome]} to ${OUTCOME_LABEL[o.toOutcome]}`, o.approvedPriceUsd ? money(o.approvedPriceUsd) : "-", o.reason, `Quotation v${o.appliesToVersion}`])} />
        {roleCan(user.role, "override.write") ? (v && !stale && !closed ? (
          <ActionForm action={recordOverrideAction.bind(null, v.id)} submit="Save override" variant="secondary">
            <label className="og-label">New decision<select className="og-select" name="toOutcome" defaultValue={v.outcome === "ACCEPT" ? "DECLINE" : "ACCEPT"}>
              {v.outcome !== "ACCEPT" && <option value="ACCEPT">Accept</option>}{v.outcome !== "DECLINE" && <option value="DECLINE">Decline</option>}
            </select></label>
            <label className="og-label">Approved price in USD (only for Accept)<input className="og-input" name="approvedPriceUsd" type="number" step="0.0001" min="0.0001" defaultValue={Number(v.targetUsd)} /></label>
            <label className="og-label">Reason (required, at least 10 characters)<textarea className="og-textarea" name="reason" required minLength={10} maxLength={500} /></label>
            <p className="og-small og-muted">An override can change the decision or the price. It cannot create line capacity.</p>
          </ActionForm>
        ) : <p className="og-small og-muted">Produce a current verdict to override it.</p>) : <p className="og-small og-muted">Only a commercial manager can override a verdict.</p>}
      </Card>
      {verdicts.length > 1 && (
        <Card title="Earlier verdicts">
          <Table columns={["Version", "Verdict", "Constraint", "When", "By"]} empty="" rows={verdicts.slice(1).map((x) => [`v${x.version}`, OUTCOME_LABEL[x.outcome], CONSTRAINT_LABEL[x.constraint] ?? x.constraint, when(x.createdAt), x.createdByName])} />
        </Card>
      )}
    </div>
  );
}
