// Form field wrapper: label above, help or error below (never placeholder-as-label).
import { WarningCircle } from "@phosphor-icons/react/dist/ssr";

export function Field({ label, required, error, help, children }: {
  label: string; required?: boolean; error?: string; help?: string; children: React.ReactNode;
}) {
  return (
    <div className={`og-field${error ? " og-field--error" : ""}`}>
      <label className="og-label">{label}{required && <span className="req">*</span>}</label>
      {children}
      {error ? <div className="og-err"><WarningCircle weight="fill" />{error}</div> : help ? <div className="og-help">{help}</div> : null}
    </div>
  );
}

export function PageHeader({ title, sub, actions }: { title: string; sub?: string; actions?: React.ReactNode }) {
  return (
    <div className="og-page-head">
      <div><h1 className="og-page-title">{title}</h1>{sub && <p className="og-page-sub">{sub}</p>}</div>
      {actions && <div className="og-page-actions">{actions}</div>}
    </div>
  );
}

export function Empty({ icon, title, text, action }: { icon: React.ReactNode; title: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="og-empty">
      <div className="og-empty-art">{icon}</div>
      <div className="og-h3">{title}</div>
      {text && <p className="og-small og-muted" style={{ maxWidth: 380 }}>{text}</p>}
      {action}
    </div>
  );
}
