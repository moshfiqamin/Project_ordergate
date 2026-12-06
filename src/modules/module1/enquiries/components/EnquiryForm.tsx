"use client";
// =============================================================================
// MODULE 1 / FEATURE 1 - Buyer enquiry form (create + edit).
//   * top fields: React Hook Form + the SAME Zod schema the server uses
//   * size x colour matrix: local state, with a live "short by N pcs" meter
//   * on submit: one server action call (saveEnquiryAction) validates again
// =============================================================================
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Plus, Trash, Equals } from "@phosphor-icons/react";
import { Field } from "@/modules/common/components/Field";
import { useToast } from "@/modules/common/components/Toast";
import { saveEnquiryAction } from "../actions";
import { distributeEvenly, breakdownTotal } from "../calc";
import { DEFAULT_SIZES } from "../labels";

type Style = { id: string; code: string; name: string; category: string; imageUrl: string | null; description: string | null };
type Cell = { colour: string; size: string; quantity: number };
type Initial = { id?: string; reference: string; buyerName: string; styleId: string; quantity: number; targetPricePerPc: number; shipmentDate: string; cells: Cell[] };

// Top-level fields only; the matrix rule is checked in the live meter and again on the server.
const topSchema = z.object({
  buyerName: z.string().trim().min(2, "Enter the buyer name"),
  styleId: z.string().min(1, "Choose a garment style"),
  quantity: z.coerce.number({ invalid_type_error: "Enter a quantity" }).int("Whole pieces only").positive("Quantity must be above zero"),
  targetPricePerPc: z.coerce.number({ invalid_type_error: "Enter a price" }).positive("Price must be above zero"),
  shipmentDate: z.string().min(1, "Pick a shipment date"),
  reference: z.string().optional(),
});
type TopValues = z.input<typeof topSchema>;

export default function EnquiryForm({ styles, initial, suggestedReference }: { styles: Style[]; initial?: Initial; suggestedReference: string }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});

  // ---- matrix state: rows = colours, columns = sizes ----
  const initialSizes = initial ? [...new Set(initial.cells.map((c) => c.size))] : DEFAULT_SIZES;
  const initialColours = initial ? [...new Set(initial.cells.map((c) => c.colour))] : ["White", "Navy"];
  const [sizes, setSizes] = useState<string[]>(initialSizes);
  const [colours, setColours] = useState<string[]>(initialColours);
  const [grid, setGrid] = useState<Record<string, number>>(() => {
    const g: Record<string, number> = {};
    initial?.cells.forEach((c) => (g[`${c.colour}|${c.size}`] = c.quantity));
    return g;
  });

  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<TopValues>({
    resolver: zodResolver(topSchema),
    defaultValues: initial
      ? { buyerName: initial.buyerName, styleId: initial.styleId, quantity: initial.quantity, targetPricePerPc: initial.targetPricePerPc, shipmentDate: initial.shipmentDate, reference: initial.reference }
      : { buyerName: "", styleId: "", quantity: undefined, targetPricePerPc: undefined, shipmentDate: "", reference: suggestedReference },
  });

  const qty = Number(watch("quantity")) || 0;
  const styleId = watch("styleId");
  const style = styles.find((s) => s.id === styleId);
  const cells: Cell[] = useMemo(() => colours.flatMap((c) => sizes.map((s) => ({ colour: c, size: s, quantity: grid[`${c}|${s}`] ?? 0 }))), [colours, sizes, grid]);
  const total = breakdownTotal(cells);
  const gap = qty - total;
  const pct = qty > 0 ? Math.min(100, Math.round((total / qty) * 100)) : 0;

  const setCell = (c: string, s: string, v: string) => setGrid((g) => ({ ...g, [`${c}|${s}`]: v === "" ? 0 : Math.max(0, Math.floor(Number(v)) || 0) }));
  function distribute() {
    const parts = distributeEvenly(qty, cells.length);
    const g: Record<string, number> = {};
    cells.forEach((c, i) => (g[`${c.colour}|${c.size}`] = parts[i]));
    setGrid(g);
  }
  const addColour = () => setColours((c) => [...c, `Colour ${c.length + 1}`]);
  const renameColour = (i: number, name: string) => {
    const old = colours[i];
    setColours((cs) => cs.map((c, j) => (j === i ? name : c)));
    setGrid((g) => Object.fromEntries(Object.entries(g).map(([k, v]) => [k.startsWith(old + "|") ? name + k.slice(old.length) : k, v])));
  };
  const removeColour = (i: number) => setColours((cs) => cs.filter((_, j) => j !== i));
  const addSize = () => { const n = prompt("New size label (for example 3XL)")?.trim().toUpperCase(); if (n && !sizes.includes(n)) setSizes((s) => [...s, n]); };

  const submit = handleSubmit((v) => {
    setServerErrors({});
    start(async () => {
      const res = await saveEnquiryAction({ ...v, id: initial?.id, cells });
      if (res.ok) {
        toast("good", res.message ?? "Saved");
        router.push(`/enquiries/${res.data.id}`);
        router.refresh();
      } else {
        setServerErrors(res.fieldErrors ?? {});
        toast("crit", "Could not save the enquiry", res.error);
      }
    });
  });

  const err = (k: keyof TopValues) => errors[k]?.message ?? serverErrors[k];
  const editing = !!initial?.id;

  return (
    <form onSubmit={submit} className="grid-2-1" noValidate>
      <div className="og-stack-16">
        <div className="og-card">
          <div className="og-card-head"><h2 className="og-h3">Enquiry details</h2></div>
          <div className="og-card-body og-form-stack">
            <div className="og-form-row">
              <Field label="Buyer name" required error={err("buyerName")}><input className="og-input" {...register("buyerName")} placeholder="Northwind Apparel" /></Field>
              <Field label="Enquiry reference" error={err("reference")} help={editing ? "Issued on first save and cannot be edited" : "Auto-suggested. Must be unique in the factory"}>
                <input className="og-input" {...register("reference")} readOnly={editing} />
              </Field>
            </div>
            <Field label="Garment style" required error={err("styleId")}>
              <select className="og-select" {...register("styleId")}>
                <option value="">Choose a style</option>
                {styles.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name} ({s.category})</option>)}
              </select>
            </Field>
            <div className="og-form-row">
              <Field label="Total quantity" required error={err("quantity")}>
                <div className="og-ingroup"><input className="og-input" type="number" min={1} {...register("quantity")} /><span className="og-addon">pcs</span></div>
              </Field>
              <Field label="Target price / piece" required error={err("targetPricePerPc")}>
                <div className="og-ingroup og-ingroup--pre"><span className="og-addon">USD</span><input className="og-input" type="number" step="0.01" min={0} {...register("targetPricePerPc")} /></div>
              </Field>
              <Field label="Required shipment date" required error={err("shipmentDate")}><input className="og-date" type="date" {...register("shipmentDate")} /></Field>
            </div>
          </div>
        </div>

        <div className="og-card">
          <div className="og-card-head">
            <h2 className="og-h3">Size and colour breakdown</h2>
            {qty > 0 && (gap === 0
              ? <span className="og-badge og-badge--good">Reconciled</span>
              : <span className="og-badge og-badge--warn">{Math.abs(gap).toLocaleString()} pcs {gap > 0 ? "short" : "over"}</span>)}
            <div className="og-card-tools">
              <button type="button" className="og-btn og-btn--secondary og-btn--sm" onClick={distribute} disabled={qty <= 0}><Equals /> Distribute evenly</button>
              <button type="button" className="og-btn og-btn--secondary og-btn--sm" onClick={addSize}><Plus /> Size</button>
              <button type="button" className="og-btn og-btn--secondary og-btn--sm" onClick={addColour}><Plus /> Colour</button>
            </div>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table className="og-table og-matrix">
              <thead><tr><th>Colour</th>{sizes.map((s) => <th key={s} className="num">{s}</th>)}<th className="num">Row total</th><th /></tr></thead>
              <tbody>
                {colours.map((c, i) => (
                  <tr key={i}>
                    <td className="rowhead"><input aria-label={`Colour name ${i + 1}`} style={{ textAlign: "left", fontWeight: 600, minWidth: 110 }} value={c} onChange={(e) => renameColour(i, e.target.value)} /></td>
                    {sizes.map((s) => (
                      <td key={s}><input aria-label={`${c} ${s}`} inputMode="numeric" value={grid[`${c}|${s}`] ?? ""} onChange={(e) => setCell(c, s, e.target.value)} placeholder="0" /></td>
                    ))}
                    <td className="tot">{sizes.reduce((a, s) => a + (grid[`${c}|${s}`] ?? 0), 0).toLocaleString()}</td>
                    <td><button type="button" className="og-icon-btn" aria-label={`Remove ${c}`} onClick={() => removeColour(i)} disabled={colours.length <= 1}><Trash size={14} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {serverErrors.cells && <div className="og-card-body"><div className="og-strip og-strip--crit"><div className="og-strip-body">{serverErrors.cells}</div></div></div>}
          <div className="og-card-foot">
            <button type="button" className="og-btn og-btn--ghost" onClick={() => router.back()}>Cancel</button>
            <button type="submit" className="og-btn og-btn--primary" style={{ marginLeft: "auto" }} disabled={pending}>{pending ? "Saving" : editing ? "Save changes" : "Create enquiry"}</button>
          </div>
        </div>
      </div>

      {/* ---- live summary column (matches the "Enquiry so far" card in Figma) ---- */}
      <div className="og-stack-16">
        {style && (
          <div className="og-media" style={{ height: 150 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {style.imageUrl && <img src={style.imageUrl} alt={style.name} />}
            <div className="og-media-tint" />
            <div className="og-media-body"><div className="og-strong">{style.name}</div><div className="og-cap" style={{ opacity: 0.8 }}>{style.code} · {style.category}</div></div>
          </div>
        )}
        <div className="og-card">
          <div className="og-card-head"><h2 className="og-h3">Enquiry so far</h2></div>
          <div className="og-card-body og-stack-12">
            <div><div className="og-eyebrow">Target order value</div><div className="og-figure">{(qty * (Number(watch("targetPricePerPc")) || 0)).toLocaleString(undefined, { maximumFractionDigits: 0 })} <span className="og-unit">USD</span></div></div>
            <hr className="og-rule" />
            <div className="meter-row">
              <span className="og-small og-muted">Split entered</span><span className="og-small og-strong og-num">{total.toLocaleString()} / {qty.toLocaleString()}</span>
              <div className={`og-meter ${gap === 0 && qty > 0 ? "og-meter--good" : "og-meter--warn"}`}><i style={{ width: `${pct}%` }} /></div>
            </div>
            <p className="og-cap og-faint">The split must reconcile with the declared quantity before the enquiry can be saved.</p>
          </div>
        </div>
      </div>
    </form>
  );
}
