// "Issue and Version Quotations".
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission, roleCan } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { fmtDay } from "@/lib/dates";
import { PageHeader } from "@/modules/common/components/Field";
import EnquiryTabs from "@/modules/module1/enquiries/components/EnquiryTabs";
import ActionForm from "@/modules/module3/shared/ActionForm";
import { Card, Strip, Table, money, when } from "@/modules/module3/shared/ui";
import { issueQuotationAction, recordResponseAction } from "@/modules/module3/quotation/actions";
import { quoteTerms } from "@/modules/module3/quotation/terms";
import { expireHolds } from "@/modules/module3/holds/service";

type Snapshot = { heldMinutes: number; assumptions: { usdBdt: number; rateCardFrom: string }; lines: { code: string; efficiencyPct: number; minutes: number }[] };

export default async function QuotationsPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("pricefloor.read");
  const { id } = await params;
  await expireHolds();
  const [enquiry, verdict, quotes, settings] = await Promise.all([
    prisma.enquiry.findUnique({ where: { id } }),
    prisma.verdict.findFirst({ where: { enquiryId: id }, orderBy: { version: "desc" }, include: { overrides: { orderBy: { createdAt: "desc" }, take: 1 } } }),
    prisma.quotation.findMany({ where: { enquiryId: id }, orderBy: { version: "desc" }, include: { verdict: true } }),
    prisma.factorySettings.findUnique({ where: { id: 1 } }),
  ]);
  if (!enquiry) notFound();
  const canIssue = roleCan(user.role, "quotation.issue");
  const closed = enquiry.status === "CONFIRMED" || enquiry.status === "LOST";
  const terms = verdict ? quoteTerms(verdict, verdict.overrides[0]) : null;
  const open = quotes.find((q) => q.status === "ISSUED");

  return (
    <div className="og-stack-16">
      <PageHeader title="Issue and Version Quotations" sub={`${enquiry.reference}, ${enquiry.buyerName}. Each quotation keeps the minutes, efficiency, rate card, exchange rate and capacity it was based on.`} />
      <EnquiryTabs id={id} active="quotations" />
      {!verdict && <Strip tone="info">A quotation is issued from a verdict. <Link href={`/enquiries/${id}/verdict`}>Produce the verdict</Link> first.</Strip>}
      {closed && <Strip tone="info">This enquiry is {enquiry.status.toLowerCase()}, so it cannot be quoted again.</Strip>}
      {verdict && terms && !closed && (
        <Card title={quotes.length ? "Re-quote (creates a new version)" : "Issue the first quotation"}>
          {!terms.ok ? <Strip tone="crit">{terms.why}</Strip> : canIssue ? (
            <ActionForm action={issueQuotationAction.bind(null, verdict.id)} submit="Issue quotation and hold capacity">
              <label className="og-label">Price per piece in USD (minimum {money(terms.minPrice)})<input className="og-input" name="priceUsd" type="number" step="0.0001" min={terms.minPrice} defaultValue={terms.defaultPrice} required /></label>
              <label className="og-label">Hold capacity for (days)<input className="og-input" name="validDays" type="number" min={1} max={60} defaultValue={settings?.holdValidityDays ?? 7} required /></label>
              <p className="og-small og-muted">Shipment date on the quotation: {fmtDay(terms.shipDate)}.</p>
            </ActionForm>
          ) : <p className="og-small og-muted">Only a merchandiser can issue a quotation.</p>}
        </Card>
      )}
      {open && canIssue && (
        <Card title={`Buyer response to ${open.reference}`}>
          <ActionForm key={open.id} action={recordResponseAction.bind(null, open.id)} submit="Save response" variant="secondary">
            <label className="og-label">Response<select className="og-select" name="buyerResponse" defaultValue={open.buyerResponse}><option value="PENDING">No answer yet</option><option value="ACCEPTED">Accepted</option><option value="NEGOTIATING">Negotiating</option><option value="REJECTED">Rejected</option></select></label>
            <label className="og-label">Follow-up note<input className="og-input" name="buyerNote" maxLength={500} defaultValue={open.buyerNote ?? ""} /></label>
          </ActionForm>
        </Card>
      )}
      <Card title="Versions">
        <Table columns={["Quotation", "Price", "Ship date", "Status", "Buyer", "Valid until", "Basis", "Issued"]} empty="No quotation has been issued yet."
          rows={quotes.map((q) => {
            const s = q.snapshot as unknown as Snapshot;
            return [
              <strong key="r" className="og-mono">{q.reference}</strong>, money(q.priceUsd), fmtDay(q.shipmentDate),
              <span key="s" className={`og-badge ${q.status === "ISSUED" ? "og-badge--info" : q.status === "CONFIRMED" ? "og-badge--good" : "og-badge--neutral"}`}>{q.status.toLowerCase()}</span>,
              q.buyerResponse.toLowerCase(), when(q.validUntil),
              <details key="b"><summary>SMV {Number(q.smv).toFixed(2)}, verdict v{q.verdict.version}</summary><div className="og-small">Floor {money(q.floorUsd)}. Rate card {s.assumptions.rateCardFrom}. {Number(q.fxRateValue).toFixed(2)} BDT per USD. {s.heldMinutes.toLocaleString()} min held: {s.lines.filter((l) => l.minutes).map((l) => `${l.code} ${l.minutes.toLocaleString()} min at ${l.efficiencyPct}%`).join(", ")}.</div></details>,
              `${q.createdByName}, ${when(q.createdAt)}`,
            ];
          })} />
      </Card>
    </div>
  );
}
