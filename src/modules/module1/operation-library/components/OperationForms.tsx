"use client";
// =============================================================================
// MODULE 1 / FEATURE 2 - client forms for the SMV library (React Hook Form + Zod).
//   NewOperationButton : drawer to add an operation with its first SMV
//   EditMetaForm       : change name / machine / garment category (NOT the SMV)
//   NewVersionForm     : issue a new SMV version with an effective date
//   ActiveToggle       : deactivate / reactivate an operation
// ALL of these call server actions; the buttons are only shown to Industrial Engineers
// but the server rejects anyone else regardless.
// =============================================================================
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Power } from "@phosphor-icons/react";
import { Field } from "@/modules/common/components/Field";
import { Drawer } from "@/modules/common/components/Overlay";
import { useToast } from "@/modules/common/components/Toast";
import { newOperationSchema, newVersionSchema, operationMetaSchema, CATEGORIES, type NewOperationInput, type NewVersionInput, type OperationMetaInput } from "../schema";
import { addSmvVersionAction, createOperationAction, setOperationActiveAction, updateOperationAction } from "../actions";

type Opts = { machines: string[]; garments: string[] };
const cap = (s: string) => s[0] + s.slice(1).toLowerCase();

/** Runs a server action, shows a toast, maps server field errors back onto the form. */
function useRun() {
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  return {
    pending,
    run: (fn: () => Promise<{ ok: boolean; message?: string; error?: string; fieldErrors?: Record<string, string>; data?: unknown }>, onOk?: (d: unknown) => void, onFieldErrors?: (e: Record<string, string>) => void) =>
      start(async () => {
        const res = await fn();
        if (res.ok) { toast("good", res.message ?? "Saved"); onOk?.(res.data); router.refresh(); }
        else { onFieldErrors?.(res.fieldErrors ?? {}); toast("crit", "Not saved", res.error); }
      }),
  };
}

export function NewOperationButton({ opts }: { opts: Opts }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { run, pending } = useRun();
  const { register, handleSubmit, setError, reset, formState: { errors } } = useForm<NewOperationInput>({
    resolver: zodResolver(newOperationSchema),
    defaultValues: { category: "SEWING", effectiveFrom: new Date().toISOString().slice(0, 10) },
  });
  const onSubmit = handleSubmit((v) =>
    run(() => createOperationAction(v), (d) => { setOpen(false); reset(); router.push(`/operations?op=${(d as { id: string }).id}`); },
      (fe) => Object.entries(fe).forEach(([k, m]) => setError(k as keyof NewOperationInput, { message: m }))));
  return (
    <>
      <button className="og-btn og-btn--primary og-btn--sm" onClick={() => setOpen(true)}><Plus /> New</button>
      {open && (
        <Drawer title="New operation" subtitle="Defined once, reused across every style" onClose={() => setOpen(false)}
          footer={<><button className="og-btn og-btn--ghost" onClick={() => setOpen(false)}>Cancel</button><button className="og-btn og-btn--primary" style={{ marginLeft: "auto" }} onClick={onSubmit} disabled={pending}>{pending ? "Saving" : "Add operation"}</button></>}>
          <form onSubmit={onSubmit} className="og-form-stack" noValidate>
            <div className="og-form-row">
              <Field label="Operation code" required error={errors.code?.message} help="Example SEW-110"><input className="og-input" {...register("code")} /></Field>
              <Field label="Category" required error={errors.category?.message}><select className="og-select" {...register("category")}>{CATEGORIES.map((c) => <option key={c} value={c}>{cap(c)}</option>)}</select></Field>
            </div>
            <Field label="Operation name" required error={errors.name?.message}><input className="og-input" {...register("name")} placeholder="Attach collar" /></Field>
            <div className="og-form-row">
              <Field label="Machine type" required error={errors.machineType?.message}><input className="og-input" list="machines" {...register("machineType")} /></Field>
              <Field label="Garment category" required error={errors.garmentCategory?.message}><input className="og-input" list="garments" {...register("garmentCategory")} /></Field>
            </div>
            <datalist id="machines">{opts.machines.map((m) => <option key={m} value={m} />)}</datalist>
            <datalist id="garments">{[...opts.garments, "All"].map((m) => <option key={m} value={m} />)}</datalist>
            <div className="og-form-row">
              <Field label="Standard minute value" required error={errors.smv?.message} help="Minutes per piece, above zero"><div className="og-ingroup"><input className="og-input" inputMode="decimal" {...register("smv")} /><span className="og-addon">min</span></div></Field>
              <Field label="Effective date" required error={errors.effectiveFrom?.message}><input className="og-date" type="date" {...register("effectiveFrom")} /></Field>
            </div>
            <Field label="Description" error={errors.description?.message}><textarea className="og-textarea" {...register("description")} /></Field>
          </form>
        </Drawer>
      )}
    </>
  );
}

export function EditMetaForm({ op, opts }: { op: OperationMetaInput; opts: Opts }) {
  const { run, pending } = useRun();
  const { register, handleSubmit, setError, formState: { errors, isDirty } } = useForm<OperationMetaInput>({ resolver: zodResolver(operationMetaSchema), defaultValues: op });
  const onSubmit = handleSubmit((v) => run(() => updateOperationAction(v), undefined, (fe) => Object.entries(fe).forEach(([k, m]) => setError(k as keyof OperationMetaInput, { message: m }))));
  return (
    <form onSubmit={onSubmit} className="og-form-stack" noValidate>
      <Field label="Category" error={errors.category?.message}><select className="og-select" {...register("category")}>{CATEGORIES.map((c) => <option key={c} value={c}>{cap(c)}</option>)}</select></Field>
      <Field label="Operation name" error={errors.name?.message}><input className="og-input" {...register("name")} /></Field>
      <Field label="Machine type" error={errors.machineType?.message}><input className="og-input" list="machines2" {...register("machineType")} /></Field>
      <Field label="Garment category" error={errors.garmentCategory?.message}><input className="og-input" list="garments2" {...register("garmentCategory")} /></Field>
      <datalist id="machines2">{opts.machines.map((m) => <option key={m} value={m} />)}</datalist>
      <datalist id="garments2">{[...opts.garments, "All"].map((m) => <option key={m} value={m} />)}</datalist>
      <button className="og-btn og-btn--secondary" disabled={pending || !isDirty} style={{ justifySelf: "start" }}>{pending ? "Saving" : "Save details"}</button>
    </form>
  );
}

export function NewVersionForm({ operationId, currentSmv, lastEffective }: { operationId: string; currentSmv: number; lastEffective: string }) {
  const { run, pending } = useRun();
  const { register, handleSubmit, setError, reset, formState: { errors } } = useForm<NewVersionInput>({
    resolver: zodResolver(newVersionSchema),
    defaultValues: { operationId, smv: undefined, effectiveFrom: new Date().toISOString().slice(0, 10) > lastEffective ? new Date().toISOString().slice(0, 10) : "", note: "" },
  });
  const onSubmit = handleSubmit((v) => run(() => addSmvVersionAction(v), () => reset({ operationId, note: "" }), (fe) => Object.entries(fe).forEach(([k, m]) => setError(k as keyof NewVersionInput, { message: m }))));
  return (
    <form onSubmit={onSubmit} className="og-form-stack" noValidate>
      <div className="og-form-row">
        <Field label="New SMV" required error={errors.smv?.message} help={`Current is ${currentSmv.toFixed(2)} min`}><div className="og-ingroup"><input className="og-input" inputMode="decimal" {...register("smv")} /><span className="og-addon">min</span></div></Field>
        <Field label="Effective date" required error={errors.effectiveFrom?.message} help="Applies to bulletins built from this date"><input className="og-date" type="date" {...register("effectiveFrom")} /></Field>
      </div>
      <Field label="Reason" error={errors.note?.message}><input className="og-input" placeholder="Time study after jig installed" {...register("note")} /></Field>
      <button className="og-btn og-btn--primary" disabled={pending} style={{ justifySelf: "start" }}>{pending ? "Saving" : "Issue new version"}</button>
    </form>
  );
}

export function ActiveToggle({ id, active }: { id: string; active: boolean }) {
  const { run, pending } = useRun();
  return (
    <button className={`og-btn og-btn--sm ${active ? "og-btn--quiet-danger" : "og-btn--secondary"}`} disabled={pending} onClick={() => run(() => setOperationActiveAction(id, !active))}>
      <Power /> {active ? "Deactivate" : "Reactivate"}
    </button>
  );
}
