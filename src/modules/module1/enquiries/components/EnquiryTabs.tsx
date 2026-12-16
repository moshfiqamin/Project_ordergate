// Sub-navigation shown on every page of one enquiry (server component, plain links).
import Link from "next/link";
import { requireUser, roleCan } from "@/lib/rbac";

const TABS = [
  { key: "overview", label: "Overview", path: "" },
  { key: "bulletin", label: "Operation bulletin", path: "/bulletin" },
  { key: "consumption", label: "Consumption basis", path: "/consumption" },
  { key: "feasibility", label: "Feasibility", path: "/feasibility" },
  { key: "costing", label: "Costing", path: "/costing" },
  { key: "verdict", label: "Verdict", path: "/verdict" },
  { key: "quotations", label: "Quotations", path: "/quotations" },
];

export default async function EnquiryTabs({ id, active }: { id: string; active: string }) {
  // only offer tabs this role can open
  const { role } = await requireUser();
  const tabs = TABS.filter((t) => !["costing", "verdict", "quotations"].includes(t.key) || roleCan(role, "pricefloor.read"));
  return (
    <div className="og-tabs" style={{ marginBottom: 20 }}>
      {tabs.map((t) => (
        <Link key={t.key} href={`/enquiries/${id}${t.path}`} className={`og-tab${active === t.key ? " is-active" : ""}`} style={{ textDecoration: "none" }}>{t.label}</Link>
      ))}
    </div>
  );
}
