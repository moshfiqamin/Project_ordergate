// MODULE 2 / FEATURE 2 - working-day capacity calendar (month view).
import Link from "next/link";
import { CaretLeft, CaretRight, WarningCircle } from "@phosphor-icons/react/dist/ssr";
import { requireUser, roleCan } from "@/lib/rbac";
import { parseDay, today, toISODay, fmtDay } from "@/lib/dates";
import { PageHeader } from "@/modules/common/components/Field";
import { getCalendarMonth } from "@/modules/module2/capacity-calendar/queries";
import { AddExceptionButton, ExceptionRows, SettingsForm } from "@/modules/module2/capacity-calendar/components/CalendarTools";

const DOW = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"]; // factory week starts Saturday
const CLS: Record<string, string> = { weekly_off: "og-day--off", holiday: "og-day--hol", eid: "og-day--eid", comp: "og-day--comp", overtime: "og-day--ot", maint: "og-day--maint", normal: "" };
const shift = (m: string, n: number) => { const d = parseDay(`${m}-01`)!; d.setUTCMonth(d.getUTCMonth() + n); return toISODay(d).slice(0, 7); };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const m = sp.m && /^\d{4}-\d{2}$/.test(sp.m) && parseDay(`${sp.m}-01`) ? sp.m : toISODay(today()).slice(0, 7);
  const cal = await getCalendarMonth(m);
  const canEdit = roleCan(user.role, "calendar.write");
  const title = parseDay(`${m}-01`)!.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  const totalMin = cal.lineTotals.reduce((s, l) => s + l.minutes, 0);

  return (
    <div className="og-stack-16">
      <PageHeader title="Working-day capacity calendar" sub="The factory calendar drives every capacity promise. Exceptions are dated, attributed and reversible."
        actions={<>
          <Link className="og-icon-btn og-icon-btn--bordered" href={`/calendar?m=${shift(m, -1)}`} aria-label="Previous month"><CaretLeft /></Link>
          <span className="og-strong" style={{ minWidth: 120, textAlign: "center" }}>{title}</span>
          <Link className="og-icon-btn og-icon-btn--bordered" href={`/calendar?m=${shift(m, 1)}`} aria-label="Next month"><CaretRight /></Link>
          {canEdit && <AddExceptionButton lines={cal.lines} defaultDate={`${m}-01`} />}
        </>} />
      <div className="grid-2-1">
        <div className="og-stack-16">
          <div className="og-card og-card--flat"><div className="og-card-body--tight og-card-body"><div className="og-legend">
            {[["#fff", "Normal working day"], ["var(--c-surface-2)", "Weekly off"], ["var(--c-crit-soft)", "Government holiday"], ["#FDF2F8", "Eid shutdown"], ["var(--c-good-soft)", "Compensating working day"], ["var(--c-warn-soft)", "Approved overtime"], ["var(--c-info-soft)", "Line maintenance"]].map(([c, t]) => <span key={t}><i style={{ background: c }} />{t}</span>)}
          </div></div></div>
          <div className="og-cal" role="grid" aria-label={title}>
            {DOW.map((d) => <div key={d} className="og-cal-dow">{d}</div>)}
            {cal.days.map((d) => (
              <div key={d.iso} className={`og-day ${d.inMonth ? CLS[d.tag] : "og-day--mute"}`}>
                <div className="og-day-n">{d.day}</div>
                {d.inMonth && d.label && <div className="og-day-tag">{d.label}</div>}
                {d.inMonth && d.reason && d.tag !== "weekly_off" && <div className="og-cap og-faint" style={{ fontSize: 10.5 }}>{d.reason}</div>}
                {d.inMonth && d.works && <div className="og-day-chips">{d.lines.map((l) => <span key={l.code} className={`og-lchip${l.on ? " on" : ""}`}>{l.code}</span>)}</div>}
              </div>
            ))}
          </div>
          {cal.nextException && cal.nextException.month !== m && (
            <div className="og-strip og-strip--warn"><WarningCircle className="ic" weight="fill" /><div className="og-strip-body">
              <div className="og-strip-title">Next calendar exception: {fmtDay(cal.nextException.start)}</div>
              <Link href={`/calendar?m=${cal.nextException.month}`} style={{ textDecoration: "underline" }}>Jump to that month</Link></div></div>
          )}
        </div>
        <div className="og-stack-16">
          <div className="og-card"><div className="og-card-head"><h2 className="og-h3">Working days</h2><span className="og-badge og-badge--neutral og-badge--bare">{title}</span></div>
            <div className="og-card-body og-stack-12">
              {cal.weekRows.map((w) => (
                <div key={w.weekStart} className="meter-row"><span className="og-small">{w.label}</span><span className={`og-small og-strong ${w.days < 5 ? "" : ""}`}>{w.days} days</span><div className={`og-meter ${w.days <= 3 ? "og-meter--crit" : w.days < 6 ? "" : "og-meter--good"}`}><i style={{ width: `${Math.min(100, (w.days / 6) * 100)}%` }} /></div></div>
              ))}
              <hr className="og-rule" /><div className="og-row"><span className="og-small og-strong">Month total</span><span style={{ marginLeft: "auto" }} className="og-figure">{cal.monthWorkingDays} <span className="og-unit">days</span></span></div>
            </div></div>
          <div className="og-table-wrap"><div className="og-card-head"><h2 className="og-h3">Available minutes</h2></div>
            <table className="og-table"><thead><tr><th>Line</th><th className="num">Days</th><th className="num">Minutes</th></tr></thead>
              <tbody>{cal.lineTotals.map((l) => <tr key={l.id}><td>{l.name}</td><td className="num">{l.days}</td><td className="num">{l.minutes.toLocaleString()}</td></tr>)}</tbody>
              <tfoot><tr><td>Total available</td><td /><td className="num">{totalMin.toLocaleString()}</td></tr></tfoot></table></div>
          <div className="og-card"><div className="og-card-head"><h2 className="og-h3">Exceptions this month</h2></div><div className="og-card-body"><ExceptionRows rows={cal.exceptions} canEdit={canEdit} /></div></div>
          <div className="og-card"><div className="og-card-head"><h2 className="og-h3">Factory settings</h2></div>
            <div className="og-card-body">{canEdit ? <SettingsForm initial={cal.settings} /> : <p className="og-small og-muted">Weekly off: {cal.settings.weeklyOffDays.map((d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d]).join(", ")}. Only production planners can change settings.</p>}</div></div>
        </div>
      </div>
    </div>
  );
}
