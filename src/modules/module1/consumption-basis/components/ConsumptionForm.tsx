"use client";
// =============================================================================
// MODULE 1 / FEATURE 4 - consumption basis form: fabric + dynamic trim list.
// Live roll-up on the right uses the same pure maths as the server (calc.ts).
// The latest fabric in-house date is computed by the server on save.
// =============================================================================
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash, CalendarCheck } from "@phosphor-icons/react";
import { Field } from "@/modules/common/components/Field";
import { useToast } from "@/modules/common/components/Toast";
import { consumptionSchema, type ConsumptionInput } from "../schema";
import { saveConsumptionAction } from "../actions";
import { fabricPerPiece, withWastage } from "../calc";
import { fmtDay } from "@/lib/dates";

type Basis = { latestFabricInhouse: string; orderFabricBy: string } | null;

export default function ConsumptionForm({ enquiryId, quantity, defaults, basis, readOnly, hasBulletin }: {
  enquiryId: string; quantity: number; defaults: Omit<ConsumptionInput, "enquiryId">; basis: Basis; readOnly: boolean; hasBulletin: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [serverErr, setServerErr] = useState<Record<string, string>>({});
  const { register, control, handleSubmit, watch, formState: { errors } } = useForm<ConsumptionInput>({
    resolver: zodResolver(consumptionSchema), defaultValues: { enquiryId, ...defaults },
  });
  const trims = useFieldArray({ control, name: "trims" });
  const w = watch();
  const wastage = Number(w.wastagePct) || 0;
  const perPc = fabricPerPiece(w.fabricUnit, Number(w.fabricConsumption) || 0);
  const totalFabric = withWastage(perPc, quantity, wastage);
  const trimTotals = useMemo(() => (w.trims ?? []).map((t) => withWastage(Number(t.perPiece) || 0, quantity, wastage)), [w.trims, quantity, wastage]);

  const onSubmit = handleSubmit((v) => {
    setServerErr({});
    start(async () => {
      const res = await saveConsumptionAction({ ...v, enquiryId });
      if (res.ok) { toast("good", "Completed", "Consumption basis saved"); router.push(`/enquiries/${enquiryId}`); router.refresh(); }
      else { setServerErr(res.fieldErrors ?? {}); toast("crit", "Not saved", res.error); }
    });
  });

  const e = (k: keyof ConsumptionInput) => (errors[k] as { message?: string } | undefined)?.message ?? serverErr[k];
  const dis = readOnly;

  return (
    <form onSubmit={onSubmit} className="grid-2-1" noValidate>
      <div className="og-stack-16">
        <div className="og-card">
          <div className="og-card-head"><h2 className="og-h3">Fabric consumption</h2></div>
          <fieldset disabled={dis} style={{ border: 0, margin: 0, minWidth: 0 }} className="og-card-body og-form-stack">
            <Field label="Fabric" required error={e("fabricName")}><input className="og-input" {...register("fabricName")} placeholder="220 GSM cotton pique" /></Field>
            <div className="og-form-row">
              <Field label="Consumption basis" required><select className="og-select" {...register("fabricUnit")}><option value="PER_PIECE">Per piece</option><option value="PER_DOZEN">Per dozen</option></select></Field>
              <Field label="Consumption" required error={e("fabricConsumption")} help="Metres or kg, as the supplier quotes"><input className="og-input" inputMode="decimal" {...register("fabricConsumption")} /></Field>
              <Field label="Allowed wastage" required error={e("wastagePct")}><div className="og-ingroup"><input className="og-input" inputMode="decimal" {...register("wastagePct")} /><span className="og-addon">%</span></div></Field>
              <Field label="Supplier lead time" required error={e("supplierLeadDays")}><div className="og-ingroup"><input className="og-input" inputMode="numeric" {...register("supplierLeadDays")} /><span className="og-addon">days</span></div></Field>
            </div>
            {/* MODULE 3 input: the price floor needs a price for every material */}
            <div className="og-form-row">
              <Field label="Fabric price" error={e("fabricUnitPrice")} help="Per metre or kg. Required before the price floor can be calculated"><input className="og-input" inputMode="decimal" {...register("fabricUnitPrice")} /></Field>
              <Field label="Price currency"><select className="og-select" {...register("fabricPriceCurrency")}><option value="BDT">BDT</option><option value="USD">USD</option></select></Field>
            </div>
          </fieldset>
        </div>
        <div className="og-card">
          <div className="og-card-head"><h2 className="og-h3">Trims and accessories</h2><span className="og-badge og-badge--neutral og-badge--bare">{trims.fields.length} lines</span>
            {!dis && <div className="og-card-tools"><button type="button" className="og-btn og-btn--secondary og-btn--sm" onClick={() => trims.append({ name: "", unit: "pcs", perPiece: "" as unknown as number, unitPrice: null, priceCurrency: "BDT" })}><Plus /> Add trim</button></div>}</div>
          {serverErr.trims && <div className="og-card-body"><div className="og-err">{serverErr.trims}</div></div>}
          <table className="og-table">
            <thead><tr><th>Trim</th><th>Unit</th><th className="num">Qty / piece</th><th className="num">Total requirement</th><th className="num">Price / unit</th><th>Currency</th><th /></tr></thead>
            <tbody>
              {trims.fields.map((f, i) => (
                <tr key={f.id}>
                  <td><input aria-label="Trim name" className="og-input" disabled={dis} {...register(`trims.${i}.name`)} />{errors.trims?.[i]?.name && <div className="og-err">{errors.trims[i]!.name!.message}</div>}</td>
                  <td style={{ width: 90 }}><input aria-label="Unit" className="og-input" disabled={dis} {...register(`trims.${i}.unit`)} /></td>
                  <td style={{ width: 130 }}><input aria-label="Quantity per piece" className="og-input" style={{ textAlign: "right" }} disabled={dis} inputMode="decimal" {...register(`trims.${i}.perPiece`)} />{errors.trims?.[i]?.perPiece && <div className="og-err">{errors.trims[i]!.perPiece!.message}</div>}</td>
                  <td className="num og-strong">{(trimTotals[i] ?? 0).toLocaleString()}</td>
                  <td style={{ width: 120 }}><input aria-label="Trim price per unit" className="og-input" style={{ textAlign: "right" }} disabled={dis} inputMode="decimal" {...register(`trims.${i}.unitPrice`)} />{errors.trims?.[i]?.unitPrice && <div className="og-err">{errors.trims[i]!.unitPrice!.message}</div>}</td>
                  <td style={{ width: 90 }}><select aria-label="Trim price currency" className="og-select" disabled={dis} {...register(`trims.${i}.priceCurrency`)}><option value="BDT">BDT</option><option value="USD">USD</option></select></td>
                  <td style={{ width: 40 }}>{!dis && <button type="button" className="og-icon-btn" aria-label="Remove trim" onClick={() => trims.remove(i)}><Trash size={14} /></button>}</td>
                </tr>
              ))}
              {trims.fields.length === 0 && <tr><td colSpan={7} className="og-small og-muted" style={{ padding: 20 }}>No trims yet.</td></tr>}
            </tbody>
          </table>
          {!dis && <div className="og-card-foot"><button className="og-btn og-btn--primary" style={{ marginLeft: "auto" }} disabled={pending}>{pending ? "Saving" : "Save consumption basis"}</button></div>}
        </div>
      </div>

      <div className="og-stack-16">
        <div className="og-card">
          <div className="og-card-head"><h2 className="og-h3">Basis roll-up</h2></div>
          <div className="og-card-body og-stack-12">
            <div><div className="og-eyebrow">Total fabric requirement</div><div className="og-figure">{totalFabric.toLocaleString()} <span className="og-unit">units</span></div><div className="og-cap og-faint">{perPc.toFixed(4)} per piece before {wastage}% wastage, for {quantity.toLocaleString()} pcs</div></div>
            <hr className="og-rule" />
            <dl className="og-kv"><dt>Trim lines</dt><dd>{trims.fields.length}</dd><dt>Wastage allowance</dt><dd>{wastage}%</dd><dt>Supplier lead time</dt><dd>{Number(w.supplierLeadDays) || 0} days</dd></dl>
          </div>
        </div>
        <div className={`og-strip ${basis ? "og-strip--info" : "og-strip--warn"}`}>
          <CalendarCheck className="ic" weight="fill" />
          <div className="og-strip-body">
            <div className="og-strip-title">Latest fabric in-house date</div>
            {basis ? <><div className="og-figure-sm">{fmtDay(basis.latestFabricInhouse)}</div><div>Place the fabric order by <strong>{fmtDay(basis.orderFabricBy)}</strong> to allow for the supplier lead time.</div></> : <div>Saved with the basis. It works back from the ship date through finishing, packing, booking, sewing days and cutting.</div>}
            {!hasBulletin && <div className="og-cap">No bulletin yet, so sewing minutes count as zero. Build the bulletin for a tighter date.</div>}
          </div>
        </div>
      </div>
    </form>
  );
}
