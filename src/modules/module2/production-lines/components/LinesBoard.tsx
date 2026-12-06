"use client";
// =============================================================================
// MODULE 2 / FEATURE 1 - Production lines board (client): cards + edit drawer.
// The drawer shows the LIVE derived capacity:
//     operators x working hours x 60 x efficiency%  = minutes per normal working day
// =============================================================================
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, X } from "@phosphor-icons/react";
import { Field } from "@/modules/common/components/Field";
import { Drawer } from "@/modules/common/components/Overlay";
import { useToast } from "@/modules/common/components/Toast";
import { fmtDay } from "@/lib/dates";
import { addEfficiencySchema, createLineSchema, updateLineSchema } from "../schema";
import { addEfficiencyRevisionAction, createLineAction, updateLineAction } from "../actions";
import { dailyCapacity } from "../calc";
import type { LineView } from "../queries";

type FormVals = { id?: string; code: string; name: string; operatorCount: number; hoursPerDay: number; categories: string[]; floorNote: string; active: boolean; efficiencyPct: number; effectiveFrom: string; reason: string };
const todayISO = () => new Date().toISOString().slice(0, 10);

function Sparkline({ points }: { points: { pct: number; label: string }[] }) {
  if (points.length < 2) return <p className="og-cap og-faint">Add a second revision to see a trend.</p>;
  const w = 360, h = 60, min = Math.min(...points.map((p) => p.pct)) - 2, max = Math.max(...points.map((p) => p.pct)) + 2;
  const xy = points.map((p, i) => [(i / (points.length - 1)) * (w - 16) + 8, h - 8 - ((p.pct - min) / (max - min)) * (h - 16)]);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" role="img" aria-label="Efficiency trend">
      <polyline points={xy.map((p) => p.join(",")).join(" ")} fill="none" stroke="var(--c-accent)" strokeWidth="2" strokeLinejoin="round" />
      {xy.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={i === xy.length - 1 ? 4 : 2.5} fill="var(--c-accent)" />)}
    </svg>
  );
}

export default function LinesBoard({ lines, categoryOptions, canEdit }: { lines: LineView[]; categoryOptions: string[]; canEdit: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [selected, setSelected] = useState<LineView | "new" | null>(null);
  const [newCat, setNewCat] = useState("");
  const [serverErr, setServerErr] = useState<Record<string, string>>({});
  const line = selected && selected !== "new" ? selected : null;
  const isNew = selected === "new";

  const defaults: FormVals = line
    ? { id: line.id, code: line.code, name: line.name, operatorCount: line.operatorCount, hoursPerDay: line.hoursPerDay, categories: line.categories, floorNote: line.floorNote ?? "", active: line.active, efficiencyPct: line.efficiency, effectiveFrom: todayISO(), reason: "" }
    : { code: "", name: "", operatorCount: 40, hoursPerDay: 10, categories: [], floorNote: "", active: true, efficiencyPct: 60, effectiveFrom: todayISO(), reason: "" };

  const { register, handleSubmit, watch, setValue, reset, formState: { errors } } = useForm<FormVals>({ defaultValues: defaults });
  const w = watch();
  const cap = dailyCapacity(Number(w.operatorCount) || 0, Number(w.hoursPerDay) || 0, Number(w.efficiencyPct) || 0);

  const open = (s: LineView | "new") => {
    setSelected(s); setServerErr({});
    const l = s === "new" ? null : s;
    reset(l ? { id: l.id, code: l.code, name: l.name, operatorCount: l.operatorCount, hoursPerDay: l.hoursPerDay, categories: l.categories, floorNote: l.floorNote ?? "", active: l.active, efficiencyPct: l.efficiency, effectiveFrom: todayISO(), reason: "" }
      : { code: "", name: "", operatorCount: 40, hoursPerDay: 10, categories: [], floorNote: "", active: true, efficiencyPct: 60, effectiveFrom: todayISO(), reason: "" });
  };
  const toggleCat = (c: string) => setValue("categories", w.categories.includes(c) ? w.categories.filter((x) => x !== c) : [...w.categories, c], { shouldDirty: true });

  /** Validate with the shared Zod schema, run the action, map errors back onto the fields. */
  function run<T>(schema: { safeParse: (v: unknown) => { success: boolean; error?: { issues: { path: (string | number)[]; message: string }[] } } }, payload: unknown, action: () => Promise<{ ok: boolean; message?: string; error?: string; fieldErrors?: Record<string, string> }>, after?: () => void) {
    const parsed = schema.safeParse(payload);
    if (!parsed.success) { const fe: Record<string, string> = {}; parsed.error!.issues.forEach((i) => (fe[String(i.path[0])] ??= i.message)); setServerErr(fe); return; }
    setServerErr({});
    start(async () => {
      const res = await action();
      if (res.ok) { toast("good", res.message ?? "Saved"); after?.(); router.refresh(); }
      else { setServerErr(res.fieldErrors ?? {}); toast("crit", "Not saved", res.error); }
    });
  }
  const v = () => ({ ...w, floorNote: w.floorNote || undefined });
  const saveLine = handleSubmit(() => {
    if (isNew) run(createLineSchema, v(), () => createLineAction(v()), () => setSelected(null));
    else run(updateLineSchema, v(), () => updateLineAction(v()), () => setSelected(null));
  });
  const saveRevision = () => run(addEfficiencySchema, { lineId: line!.id, efficiencyPct: w.efficiencyPct, effectiveFrom: w.effectiveFrom, reason: w.reason || undefined }, () => addEfficiencyRevisionAction({ lineId: line!.id, efficiencyPct: w.efficiencyPct, effectiveFrom: w.effectiveFrom, reason: w.reason || undefined }), () => setSelected(null));
  const err = (k: keyof FormVals) => serverErr[k] ?? (errors[k] as { message?: string } | undefined)?.message;
  const options = [...new Set([...categoryOptions, ...w.categories])];
  const activeLines = lines.filter((l) => l.active);

  return (
    <>
      <div className="og-page-head">
        <div><h1 className="og-page-title">Production lines</h1>
          <p className="og-page-sub">{activeLines.length} sewing lines · {activeLines.reduce((s, l) => s + l.operatorCount, 0)} operators · {activeLines.reduce((s, l) => s + l.dailyCapacity, 0).toLocaleString()} production minutes available per working day</p></div>
        {canEdit && <div className="og-page-actions"><button className="og-btn og-btn--primary" onClick={() => open("new")}><Plus /> New line</button></div>}
      </div>
      <div className="grid-cards">
        {lines.map((l) => (
          <button key={l.id} onClick={() => open(l)} className="og-card line-card" style={{ textAlign: "left", cursor: "pointer", font: "inherit", padding: 0, opacity: l.active ? 1 : 0.6 }}>
            <div className="line-card-photo" style={{ backgroundImage: `url(${l.imageUrl})` }} />
            <div className="line-card-body">
              <div className="og-row"><div><div className="og-h3">{l.name}</div><div className="og-cap og-faint">{l.categories.join(", ")}</div></div><span className="og-code" style={{ marginLeft: "auto" }}>{l.code}</span></div>
              <dl className="og-kv"><dt>Operators</dt><dd>{l.operatorCount}</dd><dt>Working hours</dt><dd>{l.hoursPerDay} h / day</dd><dt>Efficiency</dt><dd>{l.efficiency}%</dd></dl>
              <hr className="og-rule" />
              <div className="og-row"><span className="og-small og-muted">Daily capacity</span><span style={{ marginLeft: "auto" }} className="og-figure-sm">{l.dailyCapacity.toLocaleString()} <span className="og-unit">min</span></span></div>
              {!l.active && <span className="og-badge og-badge--neutral">Inactive</span>}
            </div>
          </button>
        ))}
      </div>

      {selected && (
        <Drawer title={isNew ? "New production line" : line!.name} subtitle={isNew ? "Master record and first efficiency profile" : `${line!.code} · ${line!.floorNote ?? "sewing floor"}`} onClose={() => setSelected(null)}
          footer={canEdit ? <>
            <button className="og-btn og-btn--ghost" onClick={() => setSelected(null)}>Cancel</button>
            <span style={{ marginLeft: "auto" }} className="og-row">
              {!isNew && <button className="og-btn og-btn--secondary" disabled={pending} onClick={saveRevision}>Save as new revision</button>}
              <button className="og-btn og-btn--primary" disabled={pending} onClick={saveLine}>{pending ? "Saving" : isNew ? "Create line" : "Save line"}</button>
            </span></> : undefined}>
          <fieldset disabled={!canEdit} style={{ border: 0, padding: 0, margin: 0 }} className="og-form-stack">
            <div className="og-eyebrow">Line master</div>
            <div className="og-form-row">
              <Field label="Line name" required error={err("name")}><input className="og-input" {...register("name")} /></Field>
              <Field label="Line code" required error={err("code")} help={isNew ? "Format LN-07" : undefined}><input className="og-input" {...register("code")} readOnly={!isNew} /></Field>
            </div>
            <div className="og-form-row">
              <Field label="Operators" required error={err("operatorCount")}><input className="og-input" inputMode="numeric" {...register("operatorCount")} /></Field>
              <Field label="Working hours / day" required error={err("hoursPerDay")}><div className="og-ingroup"><input className="og-input" inputMode="decimal" {...register("hoursPerDay")} /><span className="og-addon">h</span></div></Field>
            </div>
            <Field label="Garment categories" required error={err("categories")}>
              <div className="og-wrap">
                {options.map((c) => <button type="button" key={c} className={`og-chip${w.categories.includes(c) ? " is-on" : ""}`} onClick={() => toggleCat(c)}>{c}{w.categories.includes(c) && <X />}</button>)}
                <input className="og-input" style={{ width: 130, height: 28 }} placeholder="+ Add" value={newCat} onChange={(e) => setNewCat(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); const c = newCat.trim(); if (c) { toggleCat(c); setNewCat(""); } } }} />
              </div>
            </Field>
            {!isNew && <label className="og-row og-small"><input type="checkbox" {...register("active")} /> Line is active (inactive lines are skipped by capacity planning)</label>}

            <div className="og-eyebrow" style={{ marginTop: 6 }}>Efficiency profile</div>
            <div className="og-form-row">
              <Field label="Efficiency" required error={err("efficiencyPct")}><div className="og-ingroup"><input className="og-input" inputMode="decimal" {...register("efficiencyPct")} /><span className="og-addon">%</span></div></Field>
              <Field label="Effective from" required error={err("effectiveFrom")}><input className="og-date" type="date" {...register("effectiveFrom")} /></Field>
            </div>
            {!isNew && <Field label="Reason for revision" error={err("reason")}><input className="og-input" placeholder="Monthly efficiency review" {...register("reason")} /></Field>}
            {line && (
              <div className="og-card og-card--sunken"><div className="og-card-body og-stack-8">
                <div className="og-row"><strong className="og-small">Efficiency history</strong><span className="og-badge og-badge--neutral og-badge--bare" style={{ marginLeft: "auto" }}>{line.revisions.length} revisions</span></div>
                <Sparkline points={line.revisions.slice(-6).map((r) => ({ pct: r.pct, label: r.effectiveFrom }))} />
                <div className="og-stack-4">{[...line.revisions].reverse().slice(0, 4).map((r) => <div key={r.id} className="og-cap og-muted">{fmtDay(r.effectiveFrom)}: <strong>{r.pct}%</strong>{r.reason ? ` · ${r.reason}` : ""}</div>)}</div>
              </div></div>
            )}
            <div className="og-card og-card--sunken"><div className="og-card-body og-stack-6">
              <div className="og-eyebrow">Derived daily capacity</div>
              <div className="og-mono og-small">{Number(w.operatorCount) || 0} operators × {Number(w.hoursPerDay) || 0} hrs × 60 × {Number(w.efficiencyPct) || 0}%</div>
              <div><span style={{ font: "650 28px/32px var(--f)", color: "var(--c-accent-2)" }}>{cap.toLocaleString()}</span> <span className="og-unit">minutes / day</span></div>
              <p className="og-cap og-faint">Recalculates as soon as any input changes. The calendar multiplies this by the number of working days.</p>
            </div></div>
          </fieldset>
        </Drawer>
      )}
    </>
  );
}
