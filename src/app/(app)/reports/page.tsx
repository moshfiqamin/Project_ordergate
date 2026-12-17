// "Generate and Export Decision Reports and Send Automated Alerts" - reports.
import { requirePermission } from "@/lib/rbac";
import { sheetsReady } from "@/lib/google";
import { PageHeader } from "@/modules/common/components/Field";
import ActionForm from "@/modules/module3/shared/ActionForm";
import { Card, Table } from "@/modules/module3/shared/ui";
import Switcher from "@/modules/module3/reports/Switcher";
import { buildReport, REPORTS } from "@/modules/module3/reports/service";
import { exportToSheetsAction } from "@/modules/module3/reports/actions";

export const maxDuration = 60; // seconds: allows for several Google API calls on Vercel

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ type?: string; from?: string; to?: string }> }) {
  await requirePermission("reports.run");
  const r = await buildReport(await searchParams);
  const query = new URLSearchParams({ type: r.type, from: r.from, to: r.to }).toString();
  return (
    <div className="og-stack-16">
      <PageHeader title="Generate and Export Decision Reports and Send Automated Alerts" sub="Pick a report and a date range, then export it." />
      <Switcher active="reports" />
      <form className="og-inline-form" action="/reports" method="get" key={query}>
        <select className="og-select" name="type" defaultValue={r.type} aria-label="Report">{Object.entries(REPORTS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
        <label>From <input className="og-input" type="date" name="from" defaultValue={r.from} /></label>
        <label>To <input className="og-input" type="date" name="to" defaultValue={r.to} /></label>
        <button className="og-btn og-btn--primary og-btn--sm">Generate report</button>
      </form>
      <div className="grid-4">{r.summary.map((s) => <div key={s.label} className="og-tile"><span className="og-tile-label">{s.label}</span><span className="og-figure">{s.value}</span></div>)}</div>
      <Card title={r.title} tools={<a className="og-btn og-btn--secondary og-btn--sm" href={`/api/reports/csv?${query}`} download>Download CSV</a>}>
        <p className="og-small og-muted">{r.note}</p>
        <Table columns={r.columns} rows={r.rows} empty="Nothing in this date range." />
        {sheetsReady() ? <ActionForm action={exportToSheetsAction.bind(null, r.type, r.from, r.to)} submit="Export to Google Sheets" variant="secondary" />
          : <p className="og-small og-muted">Google Sheets is not connected. Download the CSV, or connect it with <span className="og-mono">npm run google:connect</span>.</p>}
      </Card>
    </div>
  );
}
