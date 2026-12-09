"use client";
// =============================================================================
// MODULE 1 / FEATURE 3 - Bulletin builder (client).
//   left  : searchable operation library (click Add)
//   right : ordered sequence (move up/down, remove, add a style-specific operation)
//   footer: LIVE total SMV per piece and total production minutes
// The maths below is only a preview; the server recomputes everything on save.
// =============================================================================
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, ArrowUp, ArrowDown, X, MagnifyingGlass } from "@phosphor-icons/react";
import { useToast } from "@/modules/common/components/Toast";
import { Modal } from "@/modules/common/components/Overlay";
import { saveBulletinAction } from "../actions";
import { totalMinutes, totalSmv } from "../calc";
import type { BulletinLineView } from "../queries";

type Lib = { id: string; code: string; name: string; machineType: string; category: "CUTTING" | "SEWING" | "FINISHING"; garmentCategory: string; smv: number; version: number };
type Line = BulletinLineView & { custom?: boolean };
const cap = (s: string) => s[0] + s.slice(1).toLowerCase();
let seq = 0;

export default function BulletinBuilder({ enquiryId, quantity, styleCategory, library, initial, readOnly }: {
  enquiryId: string; quantity: number; styleCategory: string; library: Lib[]; initial: BulletinLineView[]; readOnly: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [lines, setLines] = useState<Line[]>(initial);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("MATCH");
  const [reprice, setReprice] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [custom, setCustom] = useState({ name: "", machineType: "SNLS", category: "SEWING", smv: "" });
  const [customErr, setCustomErr] = useState("");

  const usedIds = new Set(lines.map((l) => l.operationId).filter(Boolean));
  const shown = library.filter((o) =>
    (cat === "ALL" || (cat === "MATCH" ? o.garmentCategory === styleCategory || o.garmentCategory === "All" : o.category === cat)) &&
    (!q || (o.name + o.code).toLowerCase().includes(q.toLowerCase())));

  const smvTotal = useMemo(() => totalSmv(lines.map((l) => ({ smv: reprice && l.currentSmv ? l.currentSmv : l.smv }))), [lines, reprice]);
  const minutes = totalMinutes(smvTotal, quantity);

  const add = (o: Lib) => setLines((ls) => [...ls, { key: `n${seq++}`, kind: "library", operationId: o.id, code: o.code, name: o.name, machineType: o.machineType, category: o.category, smv: o.smv, version: o.version }]);
  const move = (i: number, d: -1 | 1) => setLines((ls) => { const j = i + d; if (j < 0 || j >= ls.length) return ls; const c = [...ls]; [c[i], c[j]] = [c[j], c[i]]; return c; });
  const remove = (i: number) => setLines((ls) => ls.filter((_, j) => j !== i));

  function addCustom() {
    const smv = Number(custom.smv);
    if (custom.name.trim().length < 3) return setCustomErr("Name the operation");
    if (!(smv > 0)) return setCustomErr("SMV must be greater than zero");
    setLines((ls) => [...ls, { key: `n${seq++}`, kind: "custom", code: "LOCAL", name: custom.name.trim(), machineType: custom.machineType, category: custom.category as Line["category"], smv, custom: true }]);
    setCustom({ name: "", machineType: "SNLS", category: "SEWING", smv: "" }); setCustomErr(""); setCustomOpen(false);
  }

  function save() {
    start(async () => {
      const res = await saveBulletinAction({
        enquiryId, repriceAll: reprice,
        lines: lines.map((l) => l.kind === "existing" ? { kind: "existing", id: l.id } : l.kind === "library" ? { kind: "library", operationId: l.operationId } : { kind: "custom", name: l.name, machineType: l.machineType, category: l.category, smv: l.smv }),
      });
      if (res.ok) { toast("good", "Bulletin saved", `${res.data.totalSmv.toFixed(2)} SMV · ${res.data.totalMinutes.toLocaleString()} minutes`); router.push(`/enquiries/${enquiryId}`); router.refresh(); }
      else toast("crit", "Bulletin not saved", res.error);
    });
  }

  return (
    <div className="og-card og-card--flat" style={{ overflow: "hidden" }}>
      <div style={{ display: "grid", gridTemplateColumns: readOnly ? "minmax(0,1fr)" : "minmax(280px, 360px) minmax(0, 1fr)" }}>
        {!readOnly && (
          <div style={{ borderRight: "1px solid var(--c-line)" }}>
            <div style={{ padding: 16 }} className="og-stack-12">
              <h2 className="og-h2">Operation library</h2>
              <label className="og-search" style={{ width: "100%" }}><MagnifyingGlass /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter operations" style={{ border: 0, background: "none", outline: "none", flex: 1, font: "inherit" }} /></label>
              <div className="og-wrap">
                {[["MATCH", styleCategory], ["SEWING", "Sewing"], ["CUTTING", "Cutting"], ["FINISHING", "Finishing"], ["ALL", "All"]].map(([k, label]) => (
                  <button key={k} className={`og-chip${cat === k ? " is-on" : ""}`} onClick={() => setCat(k)}>{label}</button>
                ))}
              </div>
            </div>
            <div className="og-list" style={{ borderTop: "1px solid var(--c-line)", maxHeight: 520, overflow: "auto" }}>
              {shown.map((o) => (
                <div key={o.id} className="og-list-item" style={{ cursor: "default" }}>
                  <div className="og-grow"><div className="og-list-t">{o.name}</div><div className="og-list-s">{o.code} · {o.machineType} · {o.smv.toFixed(2)} min</div></div>
                  {usedIds.has(o.id) ? <span className="og-badge og-badge--good og-badge--bare">added</span> : <button className="og-btn og-btn--secondary og-btn--sm" onClick={() => add(o)}><Plus /> Add</button>}
                </div>
              ))}
              {shown.length === 0 && <p className="og-small og-muted" style={{ padding: 16 }}>No operations match.</p>}
            </div>
            <div style={{ padding: 12, borderTop: "1px solid var(--c-line)", textAlign: "center" }}>
              <button className="og-btn og-btn--ghost og-btn--sm" onClick={() => setCustomOpen(true)}><Plus /> Create a style-specific operation</button>
            </div>
          </div>
        )}
        <div style={{ background: "var(--c-page)" }}>
          <div className="og-card-head" style={{ background: "var(--c-surface)" }}>
            <h2 className="og-h3">Sequence</h2><span className="og-badge og-badge--neutral og-badge--bare">{lines.length} operations</span>
            <span className="og-small og-faint" style={{ marginLeft: "auto" }}>SMV / pc</span>
          </div>
          {lines.length === 0 ? <p className="og-small og-muted" style={{ padding: 24 }}>No operations yet. Add them from the library on the left.</p> : (
            <div className="og-list" style={{ background: "var(--c-surface)" }}>
              {lines.map((l, i) => (
                <div key={l.key} className={`og-list-item${l.custom ? " is-active" : ""}`} style={{ cursor: "default" }}>
                  <span className="og-ordinal">{i + 1}</span>
                  <div className="og-grow"><div className="og-list-t">{l.name}</div><div className="og-list-s">{l.custom ? "Style-specific" : l.code} · {l.machineType}{l.version ? ` · v${l.version}` : ""}</div></div>
                  {l.currentSmv != null && l.currentSmv !== l.smv && <span className="og-badge og-badge--warn og-badge--bare" title={`Library is now ${l.currentSmv.toFixed(2)}`}>newer SMV {l.currentSmv.toFixed(2)}</span>}
                  <span className="og-tag">{cap(l.category)}</span>
                  <span className="og-mono og-strong" style={{ minWidth: 44, textAlign: "right" }}>{(reprice && l.currentSmv ? l.currentSmv : l.smv).toFixed(2)}</span>
                  {!readOnly && <>
                    <button className="og-icon-btn" aria-label="Move up" onClick={() => move(i, -1)} disabled={i === 0}><ArrowUp size={14} /></button>
                    <button className="og-icon-btn" aria-label="Move down" onClick={() => move(i, 1)} disabled={i === lines.length - 1}><ArrowDown size={14} /></button>
                    <button className="og-icon-btn" aria-label={`Remove ${l.name}`} onClick={() => remove(i)}><X size={14} /></button>
                  </>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="og-sticky-foot" style={{ flexWrap: "wrap" }}>
        <div><div className="og-small og-muted">Total SMV per piece</div><div className="og-figure">{smvTotal.toFixed(2)} <span className="og-unit">min</span></div></div>
        <div><div className="og-small og-muted">Enquiry quantity</div><div className="og-figure">{quantity.toLocaleString()} <span className="og-unit">pcs</span></div></div>
        <div><div className="og-small og-muted">Total production minutes</div><div className="og-figure">{minutes.toLocaleString()} <span className="og-unit">min</span></div></div>
        {!readOnly && <>
          <label className="og-row og-small og-muted" style={{ marginLeft: "auto" }}><input type="checkbox" checked={reprice} onChange={(e) => setReprice(e.target.checked)} /> Use today&apos;s library SMVs</label>
          <button className="og-btn og-btn--primary" onClick={save} disabled={pending || lines.length === 0}>{pending ? "Saving" : "Save bulletin"}</button>
        </>}
      </div>
      {customOpen && (
        <Modal title="Style-specific operation" subtitle="Used on this style only. It does not enter the shared library." onClose={() => setCustomOpen(false)}
          footer={<><button className="og-btn og-btn--ghost" onClick={() => setCustomOpen(false)}>Cancel</button><button className="og-btn og-btn--primary" style={{ marginLeft: "auto" }} onClick={addCustom}>Add to bulletin</button></>}>
          <div className="og-field"><label className="og-label">Operation name</label><input className="og-input" value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} placeholder="Contrast tipping, collar and cuff" /></div>
          <div className="og-form-row">
            <div className="og-field"><label className="og-label">Machine type</label><input className="og-input" value={custom.machineType} onChange={(e) => setCustom({ ...custom, machineType: e.target.value })} /></div>
            <div className="og-field"><label className="og-label">Category</label><select className="og-select" value={custom.category} onChange={(e) => setCustom({ ...custom, category: e.target.value })}><option value="SEWING">Sewing</option><option value="CUTTING">Cutting</option><option value="FINISHING">Finishing</option></select></div>
            <div className="og-field"><label className="og-label">SMV (min)</label><input className="og-input" inputMode="decimal" value={custom.smv} onChange={(e) => setCustom({ ...custom, smv: e.target.value })} /></div>
          </div>
          {customErr && <div className="og-err">{customErr}</div>}
        </Modal>
      )}
    </div>
  );
}
