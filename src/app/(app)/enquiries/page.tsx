// MODULE 1 / FEATURE 1 - enquiry list with search and status filter.
import Link from "next/link";
import { Plus, MagnifyingGlass, Envelope } from "@phosphor-icons/react/dist/ssr";
import { requireUser, roleCan } from "@/lib/rbac";
import { fmtDay } from "@/lib/dates";
import { PageHeader, Empty } from "@/modules/common/components/Field";
import { listEnquiries } from "@/modules/module1/enquiries/queries";
import { STATUS_BADGE } from "@/modules/module1/enquiries/labels";

export default async function EnquiriesPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const user = await requireUser();
  const { q, status } = await searchParams;
  const rows = await listEnquiries({ q, status });
  const canWrite = roleCan(user.role, "enquiry.write");

  return (
    <div className="og-stack-16">
      <PageHeader title="Buyer enquiries" sub="Every enquiry the factory has been asked to price, with its quantity, target price and ship date."
        actions={canWrite && <Link href="/enquiries/new" className="og-btn og-btn--primary"><Plus /> New enquiry</Link>} />
      <form className="og-row" role="search">
        <label className="og-search" style={{ width: 300 }}><MagnifyingGlass /><input name="q" defaultValue={q} placeholder="Search reference, buyer or style" style={{ border: 0, background: "none", outline: "none", flex: 1, font: "inherit" }} /></label>
        <select name="status" defaultValue={status ?? "ALL"} className="og-select" style={{ width: 160 }} aria-label="Status">
          {["ALL", "DRAFT", "OPEN", "QUOTED", "CONFIRMED", "LOST"].map((s) => <option key={s} value={s}>{s === "ALL" ? "All statuses" : s[0] + s.slice(1).toLowerCase()}</option>)}
        </select>
        <button className="og-btn og-btn--secondary">Filter</button>
      </form>
      <div className="og-table-wrap">
        {rows.length === 0 ? (
          <Empty icon={<Envelope size={24} />} title="No enquiries match" text="Try a different search, or create the first enquiry." />
        ) : (
          <table className="og-table">
            <thead><tr><th>Reference</th><th>Buyer</th><th>Style</th><th className="num">Quantity</th><th className="num">Target price</th><th>Ship date</th><th>Bulletin</th><th>Status</th></tr></thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id}>
                  <td><Link href={`/enquiries/${e.id}`} className="og-mono og-strong">{e.reference}</Link></td>
                  <td>{e.buyerName}</td>
                  <td><div className="og-strong">{e.styleCode}</div><div className="og-cap og-faint">{e.styleName}</div></td>
                  <td className="num">{e.quantity.toLocaleString()}</td>
                  <td className="num">USD {e.price.toFixed(2)}</td>
                  <td>{fmtDay(e.shipmentDate)}</td>
                  <td>{e.hasBulletin ? <span className="og-badge og-badge--good">Built</span> : <span className="og-badge og-badge--neutral">Not yet</span>}</td>
                  <td><span className={`og-badge ${STATUS_BADGE[e.status]}`}>{e.status.toLowerCase()}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="og-table-foot"><span className="og-small og-muted">{rows.length} enquir{rows.length === 1 ? "y" : "ies"}</span></div>
      </div>
    </div>
  );
}
