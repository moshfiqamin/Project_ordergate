"use client";
// =============================================================================
// MODULE 3 / FEATURE 1 - Cost rate cards (client): version history + "new version" dialog.
// Only commercial managers see the button; the server action enforces it again.
// The dialog opens pre-filled from the card in force so a manager changes only what moved.
// =============================================================================
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, CheckCircle, Clock } from "@phosphor-icons/react";
import { Field, PageHeader } from "@/modules/common/components/Field";
import { Modal } from "@/modules/common/components/Overlay";
import { useToast } from "@/modules/common/components/Toast";
import { fmtDay, fmtDayDhaka } from "@/lib/dates";
import { rateCardSchema, type RateCardInput } from "../schema";
import { createRateCardAction } from "../actions";
import type { RateCardView } from "../queries";

const todayISO = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
const money = (n: number, cur: string) => `${cur === "USD" ? "$" : "৳"}${n.toLocaleString(undefined, { maximumFractionDigits: 4 })}`;

export default function RateCardsBoard({ cards, currentId, canEdit }: { cards: RateCardView[]; currentId: string | null; canEdit: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [serverErr, setServerErr] = useState<Record<string, string>>({});
  const current = cards.find((c) => c.id === currentId) ?? cards[0];

  const blank: RateCardInput = {
    effectiveFrom: todayISO(), costMinuteRate: current?.costMinuteRate ?? 0, overheadRatePerMin: current?.overheadRatePerMin ?? 0,
    commissionPct: current?.commissionPct ?? 5, freightPerPc: current?.freightPerPc ?? 0, freightCurrency: current?.freightCurrency ?? "BDT",
    minMarginPct: current?.minMarginPct ?? 10, note: "",
  };
  const { register, handleSubmit, reset, formState: { errors } } = useForm<RateCardInput>({ resolver: zodResolver(rateCardSchema), defaultValues: blank });

  const submit = handleSubmit((v) => {
    setServerErr({});
    start(async () => {
      const res = await createRateCardAction(v);
      if (res.ok) { toast("good", res.message ?? "Saved"); setOpen(false); router.refresh(); }
      else { setServerErr(res.fieldErrors ?? {}); toast("crit", "Not saved", res.error); }
    });
  });
  const err = (k: keyof RateCardInput) => (errors[k] as { message?: string } | undefined)?.message ?? serverErr[k];

  return (
    <div className="og-stack-16">
      <PageHeader
        title="Cost rate cards"
        sub="Versioned rates behind every price floor. A change is a new version with an effective date; earlier versions are never edited, so past quotations can be re-examined."
        actions={canEdit ? <button className="og-btn og-btn--primary" onClick={() => { reset(blank); setServerErr({}); setOpen(true); }}><Plus /> New version</button> : undefined}
      />
      {!canEdit && <div className="og-strip og-strip--info"><div className="og-strip-body">Read only for your role. Only the Commercial Manager maintains rate cards.</div></div>}

      {current && (
        <div className="og-card">
          <div className="og-card-head"><h2 className="og-h3">In force today</h2><span className="og-badge og-badge--good"><CheckCircle weight="fill" /> from {fmtDay(current.effectiveFrom)}</span></div>
          <div className="og-card-body grid-4">
            <div><div className="og-eyebrow">Cost minute rate</div><div className="og-figure-sm">{money(current.costMinuteRate, "BDT")}</div><div className="og-cap og-faint">per standard minute</div></div>
            <div><div className="og-eyebrow">Factory overhead</div><div className="og-figure-sm">{money(current.overheadRatePerMin, "BDT")}</div><div className="og-cap og-faint">per standard minute</div></div>
            <div><div className="og-eyebrow">Commission</div><div className="og-figure-sm">{current.commissionPct}%</div><div className="og-cap og-faint">of the selling price</div></div>
            <div><div className="og-eyebrow">Minimum margin</div><div className="og-figure-sm">{current.minMarginPct}%</div><div className="og-cap og-faint">of the selling price</div></div>
          </div>
        </div>
      )}

      <div className="og-card">
        <div className="og-card-head"><h2 className="og-h3">Version history</h2><span className="og-badge og-badge--neutral og-badge--bare">{cards.length} versions</span></div>
        <table className="og-table">
          <thead><tr><th>Effective from</th><th className="num">Minute rate</th><th className="num">Overhead / min</th><th className="num">Commission</th><th className="num">Freight / pc</th><th className="num">Min margin</th><th>Saved by</th><th /></tr></thead>
          <tbody>
            {cards.map((c) => (
              <tr key={c.id}>
                <td className="og-strong">{fmtDay(c.effectiveFrom)}{c.note && <div className="og-cap og-faint">{c.note}</div>}</td>
                <td className="num">{money(c.costMinuteRate, "BDT")}</td>
                <td className="num">{money(c.overheadRatePerMin, "BDT")}</td>
                <td className="num">{c.commissionPct}%</td>
                <td className="num">{money(c.freightPerPc, c.freightCurrency)}</td>
                <td className="num">{c.minMarginPct}%</td>
                <td className="og-small">{c.createdByName}<div className="og-cap og-faint">{fmtDayDhaka(c.createdAt)}</div></td>
                <td>{c.id === currentId ? <span className="og-badge og-badge--good">In force</span> : c.effectiveFrom > todayISO() ? <span className="og-badge og-badge--info"><Clock /> Scheduled</span> : <span className="og-badge og-badge--neutral">Superseded</span>}
                  {c.inUse > 0 && <div className="og-cap og-faint">used in {c.inUse} calc{c.inUse > 1 ? "s" : ""}</div>}</td>
              </tr>
            ))}
            {cards.length === 0 && <tr><td colSpan={8} className="og-small og-muted" style={{ padding: 20 }}>No rate card yet. Add the first version to enable price-floor calculations.</td></tr>}
          </tbody>
        </table>
      </div>

      {open && (
        <Modal title="New rate card version" subtitle="Takes effect on the date below. Earlier versions stay as they are." onClose={() => setOpen(false)}
          footer={<><button className="og-btn og-btn--secondary" onClick={() => setOpen(false)}>Cancel</button><button className="og-btn og-btn--primary" form="ratecard-form" disabled={pending}>{pending ? "Saving" : "Save version"}</button></>}>
          <form id="ratecard-form" onSubmit={submit} className="og-form-stack" noValidate>
            <Field label="Effective from" required error={err("effectiveFrom")}><input type="date" className="og-input" {...register("effectiveFrom")} /></Field>
            <div className="og-form-row">
              <Field label="Cost minute rate" required error={err("costMinuteRate")} help="BDT per standard minute"><input className="og-input" inputMode="decimal" {...register("costMinuteRate")} /></Field>
              <Field label="Factory overhead rate" required error={err("overheadRatePerMin")} help="BDT per standard minute"><input className="og-input" inputMode="decimal" {...register("overheadRatePerMin")} /></Field>
            </div>
            <div className="og-form-row">
              <Field label="Commission" required error={err("commissionPct")} help="% of the selling price"><div className="og-ingroup"><input className="og-input" inputMode="decimal" {...register("commissionPct")} /><span className="og-addon">%</span></div></Field>
              <Field label="Minimum acceptable margin" required error={err("minMarginPct")} help="% of the selling price"><div className="og-ingroup"><input className="og-input" inputMode="decimal" {...register("minMarginPct")} /><span className="og-addon">%</span></div></Field>
            </div>
            <div className="og-form-row">
              <Field label="Freight per piece" required error={err("freightPerPc")}><input className="og-input" inputMode="decimal" {...register("freightPerPc")} /></Field>
              <Field label="Freight currency" required><select className="og-select" {...register("freightCurrency")}><option value="BDT">BDT</option><option value="USD">USD</option></select></Field>
            </div>
            <Field label="Reason or note" error={err("note")} help="Shown in the version history and the audit trail"><input className="og-input" {...register("note")} placeholder="Annual rate review" /></Field>
          </form>
        </Modal>
      )}
    </div>
  );
}
