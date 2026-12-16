"use client";
// Breadcrumb in the top bar, built from the URL (e.g. /enquiries/abc -> Enquiries / Detail).
import Link from "next/link";
import { usePathname } from "next/navigation";

const LABELS: Record<string, string> = {
  enquiries: "Enquiries", new: "New", operations: "Operation library", lines: "Production lines", calendar: "Capacity calendar",
  capacity: "Free capacity", feasibility: "Feasibility check", admin: "Administration", users: "Users and roles", audit: "Audit trail",
  bulletin: "Operation bulletin", consumption: "Consumption basis", costing: "Costing", "rate-cards": "Cost rate cards", edit: "Edit",
  verdict: "Verdict", quotations: "Quotations", holds: "Capacity holds", variance: "Variance review", reports: "Decision reports", alerts: "Alerts",
};

export default function Crumbs() {
  const parts = usePathname().split("/").filter(Boolean);
  if (parts.length === 0) return <div className="og-crumbs"><strong>Dashboard</strong></div>;
  let href = "";
  return (
    <div className="og-crumbs">
      {parts.map((p, i) => {
        href += "/" + p;
        const label = LABELS[p] ?? "Detail";
        const last = i === parts.length - 1;
        return (
          <span key={href} className="og-row" style={{ gap: 7 }}>
            {i > 0 && <span className="sep">/</span>}
            {last ? <strong>{label}</strong> : p === "admin" ? <span>{label}</span> : /* no /admin page */ <Link href={href}>{label}</Link>}
          </span>
        );
      })}
    </div>
  );
}
