// "Manage Capacity Holds, Confirmation and Expiry".
import Link from "next/link";
import { requirePermission, roleCan } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { fmtDay } from "@/lib/dates";
import { PageHeader } from "@/modules/common/components/Field";
import ActionForm from "@/modules/module3/shared/ActionForm";
import { Card, when } from "@/modules/module3/shared/ui";
import { expireHolds } from "@/modules/module3/holds/service";
import { confirmOrderAction, extendHoldAction, markLostAction, saveHoldSettingsAction, withdrawHoldAction } from "@/modules/module3/holds/actions";
import { listReservations } from "@/modules/module2/capacity-netting/queries";

export default async function HoldsPage() {
  const user = await requirePermission("reports.run");
  await expireHolds();
  const [reservations, quotes, settings] = await Promise.all([
    listReservations(),
    prisma.quotation.findMany({ where: { status: "ISSUED" } }),
    prisma.factorySettings.findUnique({ where: { id: 1 } }),
  ]);
  const manage = roleCan(user.role, "capacity.allocate");
  const holds = reservations.filter((r) => r.status === "HELD");
  const committed = reservations.filter((r) => r.status === "COMMITTED");

  return (
    <div className="og-stack-16">
      <PageHeader title="Manage Capacity Holds, Confirmation and Expiry" sub="A quotation holds line minutes for a limited time. Confirm it when the buyer orders; otherwise it is released automatically." />
      {!manage && <p className="og-small og-muted">Only the production planner confirms, extends or releases holds.</p>}
      <Card title={`Live holds (${holds.length})`}>
        {!holds.length && <p className="og-small og-muted">No capacity is on hold.</p>}
        {holds.map((h) => {
          const q = quotes.find((x) => x.enquiryId === h.enquiryId);
          return (
            <div key={h.enquiryId} className="og-panel og-stack-8">
              <div><Link className="og-mono og-strong" href={`/enquiries/${h.enquiryId}/quotations`}>{q?.reference ?? h.reference}</Link> {h.buyerName}: <strong>{h.minutes.toLocaleString()} min</strong>, expires {h.expiresAt ? when(new Date(h.expiresAt)) : "-"}</div>
              <div className="og-small og-muted">{q ? `Buyer response: ${q.buyerResponse.toLowerCase()}${q.buyerNote ? ` (${q.buyerNote})` : ""}` : "Held directly by the planner, without a quotation."}</div>
              {manage && (
                <div className="og-inline-form">
                  <ActionForm inline action={confirmOrderAction.bind(null, h.enquiryId)} submit="Confirm order" />
                  <ActionForm inline action={extendHoldAction.bind(null, h.enquiryId)} submit="Extend" variant="secondary"><input className="og-input" type="number" name="days" min={1} max={30} defaultValue={3} aria-label="Days to extend" /></ActionForm>
                  <ActionForm inline action={withdrawHoldAction.bind(null, h.enquiryId)} submit="Release hold" variant="secondary" />
                  <ActionForm inline action={markLostAction.bind(null, h.enquiryId)} submit="Mark lost" variant="quiet-danger"><input className="og-input" name="lostReason" placeholder="Why was it lost?" aria-label="Lost reason" required minLength={3} /></ActionForm>
                </div>
              )}
            </div>
          );
        })}
      </Card>
      <Card title={`Confirmed orders (${committed.length})`}>
        {!committed.length && <p className="og-small og-muted">No order is confirmed yet.</p>}
        {committed.map((c) => <div key={c.enquiryId}><Link className="og-mono og-strong" href={`/enquiries/${c.enquiryId}`}>{c.reference}</Link> {c.buyerName}: {c.minutes.toLocaleString()} min, weeks from {fmtDay(c.from)} to {fmtDay(c.to)}</div>)}
      </Card>
      {manage && (
        <Card title="Hold settings">
          <ActionForm action={saveHoldSettingsAction} submit="Save settings" variant="secondary">
            <label className="og-label">Default validity of a hold (days)<input className="og-input" type="number" name="holdValidityDays" min={1} max={60} defaultValue={settings?.holdValidityDays ?? 7} /></label>
            <label className="og-label">Warn this many days before expiry<input className="og-input" type="number" name="holdWarningDays" min={1} max={30} defaultValue={settings?.holdWarningDays ?? 2} /></label>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
