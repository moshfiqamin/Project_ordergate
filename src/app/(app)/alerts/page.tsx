// "Generate and Export Decision Reports and Send Automated Alerts" - alerts.
import Link from "next/link";
import { requirePermission, roleCan } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { mailReady } from "@/lib/google";
import { PageHeader } from "@/modules/common/components/Field";
import ActionForm from "@/modules/module3/shared/ActionForm";
import { Card, Strip, Table, when } from "@/modules/module3/shared/ui";
import Switcher from "@/modules/module3/reports/Switcher";
import { acknowledgeAlertAction, checkAlertsAction, saveAlertSettingsAction } from "@/modules/module3/alerts/actions";

export const maxDuration = 60; // seconds: allows for several Google API calls on Vercel

export default async function AlertsPage() {
  const user = await requirePermission("reports.run");
  const [alerts, settings] = await Promise.all([
    prisma.alert.findMany({ orderBy: [{ resolvedAt: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }], take: 100 }),
    prisma.factorySettings.findUnique({ where: { id: 1 } }),
  ]);
  const openAlerts = alerts.filter((a) => !a.resolvedAt), done = alerts.filter((a) => a.resolvedAt);
  const email = (s: string) => (s === "SENT" ? "Emailed" : s === "FAILED" ? "Email failed" : "In app only");
  return (
    <div className="og-stack-16">
      <PageHeader title="Generate and Export Decision Reports and Send Automated Alerts" sub="Holds about to expire, unanswered enquiries, exchange-rate movement and overrides. Each event is raised once." />
      <Switcher active="alerts" />
      {!mailReady() && <Strip tone="info">Gmail is not connected, so alerts appear here only. Connect it with npm run google:connect.</Strip>}
      <ActionForm action={checkAlertsAction} submit="Check now" />
      <Card title={`Open alerts (${openAlerts.length})`}>
        {!openAlerts.length && <p className="og-small og-muted">Nothing needs attention.</p>}
        {openAlerts.map((a) => (
          <div key={a.id} className="og-panel og-stack-6">
            <div className="og-strong">{a.enquiryId ? <Link href={`/enquiries/${a.enquiryId}`}>{a.title}</Link> : a.title}</div>
            <div>{a.body}</div>
            <div className="og-small og-muted">{when(a.createdAt)}. For {a.recipients.join(", ")}. {email(a.emailStatus)}.{a.acknowledgedAt && " Followed up."}</div>
            {!a.acknowledgedAt && <ActionForm inline action={acknowledgeAlertAction.bind(null, a.id)} submit="Mark followed up" variant="secondary" />}
          </div>
        ))}
      </Card>
      <Card title="Resolved">
        <Table columns={["Alert", "Raised", "Resolved", "Email"]} empty="No resolved alert yet." rows={done.map((a) => [a.title, when(a.createdAt), when(a.resolvedAt!), email(a.emailStatus)])} />
      </Card>
      {roleCan(user.role, "alerts.settings") && (
        <Card title="Alert settings">
          <ActionForm action={saveAlertSettingsAction} submit="Save settings" variant="secondary">
            <label className="og-label">An enquiry is unanswered after (days)<input className="og-input" type="number" name="unansweredDays" min={1} max={60} defaultValue={settings?.unansweredDays ?? 3} /></label>
            <label className="og-label">Exchange-rate movement that raises an alert (%)<input className="og-input" type="number" step="0.1" name="fxAlertThresholdPct" min={0.1} max={50} defaultValue={Number(settings?.fxAlertThresholdPct ?? 2)} /></label>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
