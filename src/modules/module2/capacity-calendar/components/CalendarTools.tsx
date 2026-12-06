"use client";
// =============================================================================
// MODULE 2 / FEATURE 2 - calendar tools (client): add-exception modal, revoke buttons,
// factory settings form. Each calls a server action; planners only (server enforced).
// =============================================================================
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash } from "@phosphor-icons/react";
import { Field } from "@/modules/common/components/Field";
import { Modal } from "@/modules/common/components/Overlay";
import { useToast } from "@/modules/common/components/Toast";
import { fmtDay, DOW_LABELS } from "@/lib/dates";
import { EXCEPTION_LABEL, EXCEPTION_TYPES, exceptionSchema, settingsSchema, type SettingsInput } from "../schema";
import { addExceptionAction, revokeExceptionAction, updateSettingsAction } from "../actions";

type Line = { id: string; code: string; name: string };
type Run = (fn: () => Promise<{ ok: boolean; message?: string; error?: string; fieldErrors?: Record<string, string> }>, ok?: () => void) => void;

function useRun(): { run: Run; pending: boolean; errs: Record<string, string>; setErrs: (e: Record<string, string>) => void } {
  const toast = useToast(); const router = useRouter(); const [pending, start] = useTransition(); const [errs, setErrs] = useState<Record<string, string>>({});
  return { pending, errs, setErrs, run: (fn, ok) => start(async () => { const r = await fn(); if (r.ok) { toast("good", r.message ?? "Saved"); setErrs({}); ok?.(); router.refresh(); } else { setErrs(r.fieldErrors ?? {}); toast("crit", "Not saved", r.error); } }) };
}

export function AddExceptionButton({ lines, defaultDate }: { lines: Line[]; defaultDate: string }) {
  const [open, setOpen] = useState(false);
  const { run, pending, errs, setErrs } = useRun();
  const [f, setF] = useState({ type: "EID_SHUTDOWN" as (typeof EXCEPTION_TYPES)[number], startDate: defaultDate, endDate: defaultDate, lineIds: [] as string[], extraHours: "2", reason: "" });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));
  const lineScoped = f.type === "MAINTENANCE";
  const toggleLine = (id: string) => set("lineIds", f.lineIds.includes(id) ? f.lineIds.filter((x) => x !== id) : [...f.lineIds, id]);

  function submit() {
    const payload = { ...f, extraHours: f.type === "OVERTIME" ? Number(f.extraHours) : undefined };
    const p = exceptionSchema.safeParse(payload);
    if (!p.success) { const fe: Record<string, string> = {}; p.error.issues.forEach((i) => (fe[String(i.path[0])] ??= i.message)); return setErrs(fe); }
    run(() => addExceptionAction(payload), () => setOpen(false));
  }
  return (
    <>
      <button className="og-btn og-btn--primary" onClick={() => setOpen(true)}><Plus /> Add exception</button>
      {open && (
        <Modal title="Add calendar exception" subtitle="Dated, attributed and reversible" onClose={() => setOpen(false)}
          footer={<><button className="og-btn og-btn--ghost" onClick={() => setOpen(false)}>Cancel</button><button className="og-btn og-btn--primary" style={{ marginLeft: "auto" }} disabled={pending} onClick={submit}>{pending ? "Saving" : "Save exception"}</button></>}>
          <Field label="Exception type" required>
            <div className="og-wrap">{EXCEPTION_TYPES.map((t) => <button type="button" key={t} className={`og-chip${f.type === t ? " is-on" : ""}`} onClick={() => set("type", t)}>{EXCEPTION_LABEL[t]}</button>)}</div>
          </Field>
          <div className="og-form-row">
            <Field label="From" required error={errs.startDate}><input className="og-date" type="date" value={f.startDate} onChange={(e) => { set("startDate", e.target.value); if (e.target.value > f.endDate) set("endDate", e.target.value); }} /></Field>
            <Field label="To" required error={errs.endDate}><input className="og-date" type="date" value={f.endDate} min={f.startDate} onChange={(e) => set("endDate", e.target.value)} /></Field>
            {f.type === "OVERTIME" && <Field label="Extra hours" required error={errs.extraHours}><input className="og-input" inputMode="decimal" value={f.extraHours} onChange={(e) => set("extraHours", e.target.value)} /></Field>}
          </div>
          <Field label="Applies to" error={errs.lineIds} help={lineScoped ? "Maintenance blocks only the lines you choose" : "Leave all unchecked to apply to the whole factory"}>
            <div className="og-wrap">{lines.map((l) => <button type="button" key={l.id} className={`og-chip${f.lineIds.includes(l.id) ? " is-on" : ""}`} onClick={() => toggleLine(l.id)}>{l.name}</button>)}</div>
          </Field>
          <Field label="Reason" required error={errs.reason} help="Shown in the audit trail"><input className="og-input" value={f.reason} onChange={(e) => set("reason", e.target.value)} placeholder="Eid-ul-Fitr shutdown, notified to buyers" /></Field>
          <div className="og-strip og-strip--info"><div className="og-strip-body">Saving recalculates free capacity. Open quotations that fall in the window should be re-checked.</div></div>
        </Modal>
      )}
    </>
  );
}

export function RevokeButton({ id }: { id: string }) {
  const { run, pending } = useRun();
  return <button className="og-icon-btn" aria-label="Revoke exception" disabled={pending} onClick={() => confirm("Revoke this exception? The days return to the normal calendar.") && run(() => revokeExceptionAction(id))}><Trash size={14} /></button>;
}

export function SettingsForm({ initial }: { initial: SettingsInput }) {
  const { run, pending, errs, setErrs } = useRun();
  const [s, setS] = useState({ ...initial, weeklyOffDays: [...(initial.weeklyOffDays as number[])] });
  const num = (k: keyof Omit<SettingsInput, "weeklyOffDays">, label: string) => (
    <Field key={k} label={label} error={errs[k]}><input className="og-input" inputMode="numeric" value={String(s[k])} onChange={(e) => setS({ ...s, [k]: e.target.value })} /></Field>
  );
  function save() {
    const p = settingsSchema.safeParse(s);
    if (!p.success) { const fe: Record<string, string> = {}; p.error.issues.forEach((i) => (fe[String(i.path[0])] ??= i.message)); return setErrs(fe); }
    run(() => updateSettingsAction(s));
  }
  return (
    <div className="og-stack-12">
      <Field label="Weekly off days" error={errs.weeklyOffDays}>
        <div className="og-wrap">{DOW_LABELS.map((d, i) => <button type="button" key={d} className={`og-chip${s.weeklyOffDays.includes(i) ? " is-on" : ""}`} onClick={() => setS({ ...s, weeklyOffDays: s.weeklyOffDays.includes(i) ? s.weeklyOffDays.filter((x) => x !== i) : [...s.weeklyOffDays, i] })}>{d}</button>)}</div>
      </Field>
      <div className="og-form-row">{num("cuttingDays", "Cutting (days)")}{num("finishingDays", "Finishing (days)")}{num("packingDays", "Packing (days)")}</div>
      <div className="og-form-row">{num("bookingDays", "Booking (days)")}{num("fabricBufferDays", "Fabric buffer (days)")}{num("holdValidityDays", "Hold validity (days)")}</div>
      <button className="og-btn og-btn--secondary" style={{ justifySelf: "start" }} disabled={pending} onClick={save}>{pending ? "Saving" : "Save settings"}</button>
    </div>
  );
}

export function ExceptionRows({ rows, canEdit }: { rows: { id: string; type: string; start: string; end: string; reason: string; lineCode: string | null; extraHours: number | null }[]; canEdit: boolean }) {
  if (rows.length === 0) return <p className="og-small og-muted">No exceptions this month.</p>;
  return (
    <div className="og-stack-12">
      {rows.map((r) => (
        <div key={r.id} className="og-row-12">
          <div className="og-grow"><div className="og-small og-strong">{EXCEPTION_LABEL[r.type as keyof typeof EXCEPTION_LABEL]}{r.lineCode ? ` · ${r.lineCode}` : ""}{r.extraHours ? ` · +${r.extraHours}h` : ""}</div>
            <div className="og-cap og-faint">{fmtDay(r.start)}{r.end !== r.start ? ` to ${fmtDay(r.end)}` : ""} · {r.reason}</div></div>
          {canEdit && <RevokeButton id={r.id} />}
        </div>
      ))}
    </div>
  );
}
