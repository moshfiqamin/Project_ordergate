"use client";
// Admin screen pieces (client): create-user form and per-row role / active controls.
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Field } from "@/modules/common/components/Field";
import { useToast } from "@/modules/common/components/Toast";
import { createUserAction, updateUserAction } from "./actions";

const ROLES = [["MERCHANDISER", "Merchandiser"], ["INDUSTRIAL_ENGINEER", "Industrial Engineer"], ["PRODUCTION_PLANNER", "Production Planner"], ["COMMERCIAL_MANAGER", "Commercial Manager"], ["ADMIN", "Administrator"]] as const;
type Res = { ok: boolean; message?: string; error?: string; fieldErrors?: Record<string, string> };

export function CreateUserForm() {
  const toast = useToast(); const router = useRouter(); const [pending, start] = useTransition();
  const [f, setF] = useState({ name: "", email: "", role: "MERCHANDISER", password: "" }); const [errs, setErrs] = useState<Record<string, string>>({});
  const submit = () => start(async () => { const r: Res = await createUserAction(f); if (r.ok) { toast("good", "User created"); setF({ name: "", email: "", role: "MERCHANDISER", password: "" }); setErrs({}); router.refresh(); } else { setErrs(r.fieldErrors ?? {}); toast("crit", "Not created", r.error); } });
  return (
    <div className="og-form-stack">
      <div className="og-form-row">
        <Field label="Full name" required error={errs.name}><input className="og-input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Email" required error={errs.email}><input className="og-input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
      </div>
      <div className="og-form-row">
        <Field label="Role" required><select className="og-select" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{ROLES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Temporary password" required error={errs.password}><input className="og-input" type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
      </div>
      <button className="og-btn og-btn--primary" style={{ justifySelf: "start" }} disabled={pending} onClick={submit}>{pending ? "Creating" : "Create user"}</button>
    </div>
  );
}

export function UserRowControls({ id, role, active, isSelf }: { id: string; role: string; active: boolean; isSelf: boolean }) {
  const toast = useToast(); const router = useRouter(); const [pending, start] = useTransition();
  const go = (patch: { role?: string; active?: boolean }) => start(async () => { const r: Res = await updateUserAction(id, patch as never); toast(r.ok ? "good" : "crit", r.ok ? "Updated" : "Not updated", r.ok ? undefined : r.error); router.refresh(); });
  return (
    <div className="og-row">
      <select className="og-select" style={{ width: 190, height: 30 }} value={role} disabled={pending || isSelf} onChange={(e) => go({ role: e.target.value })} aria-label="Role">{ROLES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
      <button className={`og-btn og-btn--sm ${active ? "og-btn--quiet-danger" : "og-btn--secondary"}`} disabled={pending || isSelf} onClick={() => go({ active: !active })}>{active ? "Deactivate" : "Reactivate"}</button>
    </div>
  );
}
