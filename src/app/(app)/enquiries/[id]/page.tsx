// MODULE 1 - enquiry overview: facts, size x colour matrix and links to the other features.
import Link from "next/link";
import { notFound } from "next/navigation";
import { PencilSimple } from "@phosphor-icons/react/dist/ssr";
import { requireUser, roleCan } from "@/lib/rbac";
import { fmtDay, fmtDayDhaka, diffDays, parseDay, today } from "@/lib/dates";
import { PageHeader } from "@/modules/common/components/Field";
import EnquiryTabs from "@/modules/module1/enquiries/components/EnquiryTabs";
import { getEnquiry } from "@/modules/module1/enquiries/queries";
import { STATUS_BADGE } from "@/modules/module1/enquiries/labels";

export default async function EnquiryOverview({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const e = await getEnquiry(id);
  if (!e) notFound();
  const colours = [...new Set(e.cells.map((c) => c.colour))];
  const sizes = [...new Set(e.cells.map((c) => c.size))];
  const cell = (c: string, s: string) => e.cells.find((x) => x.colour === c && x.size === s)?.quantity ?? 0;
  const leadDays = diffDays(parseDay(e.shipmentDate)!, today());
  const editable = roleCan(user.role, "enquiry.write") && e.status !== "CONFIRMED" && e.status !== "LOST";

  return (
    <div className="og-stack-16">
      <PageHeader
        title={e.reference}
        sub={`${e.buyerName} · ${e.style.name} · opened ${fmtDayDhaka(e.createdAt)} by ${e.createdByName}`}
        actions={<><span className={`og-badge ${STATUS_BADGE[e.status]}`}>{e.status.toLowerCase()}</span>{editable && <Link href={`/enquiries/${e.id}/edit`} className="og-btn og-btn--secondary"><PencilSimple /> Edit</Link>}</>}
      />
      <EnquiryTabs id={e.id} active="overview" />
      <div className="grid-4">
        <div className="og-tile"><span className="og-tile-label">Quantity</span><span className="og-figure">{e.quantity.toLocaleString()}</span><span className="og-cap og-faint">pieces</span></div>
        <div className="og-tile"><span className="og-tile-label">Target price</span><span className="og-figure">{e.price.toFixed(2)}</span><span className="og-cap og-faint">{e.currency} per piece</span></div>
        <div className="og-tile"><span className="og-tile-label">Order value</span><span className="og-figure">{(e.quantity * e.price).toLocaleString(undefined, { maximumFractionDigits: 0 })}</span><span className="og-cap og-faint">{e.currency}</span></div>
        <div className="og-tile"><span className="og-tile-label">Ship date</span><span className="og-figure-sm" style={{ paddingTop: 4 }}>{fmtDay(e.shipmentDate)}</span><span className="og-cap og-faint">{leadDays > 0 ? `${leadDays} days from today` : "date has passed"}</span></div>
      </div>
      <div className="grid-2-1">
        <div className="og-card">
          <div className="og-card-head"><h2 className="og-h3">Size and colour breakdown</h2><span className="og-badge og-badge--good">Reconciled</span></div>
          <div style={{ overflowX: "auto" }}>
            <table className="og-table">
              <thead><tr><th>Colour</th>{sizes.map((s) => <th key={s} className="num">{s}</th>)}<th className="num">Total</th></tr></thead>
              <tbody>
                {colours.map((c) => (
                  <tr key={c}><td className="og-strong">{c}</td>{sizes.map((s) => <td key={s} className="num">{cell(c, s).toLocaleString()}</td>)}<td className="num og-strong">{sizes.reduce((a, s) => a + cell(c, s), 0).toLocaleString()}</td></tr>
                ))}
              </tbody>
              <tfoot><tr><td>All colours</td>{sizes.map((s) => <td key={s} className="num">{colours.reduce((a, c) => a + cell(c, s), 0).toLocaleString()}</td>)}<td className="num">{e.quantity.toLocaleString()}</td></tr></tfoot>
            </table>
          </div>
        </div>
        <div className="og-stack-16">
          <div className="og-card"><div className="og-card-head"><h2 className="og-h3">Style</h2></div>
            <div className="og-card-body og-row-12">
              {e.style.imageUrl && <div className="og-thumb og-thumb--72">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={e.style.imageUrl} alt="" /></div>}
              <div><div className="og-strong">{e.style.code}</div><div className="og-small og-muted">{e.style.name}</div><span className="og-tag" style={{ marginTop: 6 }}>{e.style.category}</span></div>
            </div>
          </div>
          <div className="og-card"><div className="og-card-head"><h2 className="og-h3">Next steps</h2></div>
            <div className="og-card-body og-stack-12">
              <Link href={`/enquiries/${e.id}/bulletin`} className="og-row-12" style={{ textDecoration: "none", color: "inherit" }}>
                <span className={`og-badge ${e.bulletin ? "og-badge--good" : "og-badge--warn"}`}>{e.bulletin ? "Built" : "To do"}</span>
                <div><div className="og-small og-strong">Operation bulletin</div><div className="og-cap og-faint">{e.bulletin ? `${e.bulletin.totalSmv.toFixed(2)} SMV · ${e.bulletin.totalMinutes.toLocaleString()} min` : "Engineer builds it from the library"}</div></div>
              </Link>
              <Link href={`/enquiries/${e.id}/consumption`} className="og-row-12" style={{ textDecoration: "none", color: "inherit" }}>
                <span className={`og-badge ${e.consumption ? "og-badge--good" : "og-badge--warn"}`}>{e.consumption ? "Recorded" : "To do"}</span>
                <div><div className="og-small og-strong">Consumption basis</div><div className="og-cap og-faint">{e.consumption ? `Fabric by ${fmtDay(e.consumption.latestFabricInhouse)}` : "Merchandiser records fabric and trims"}</div></div>
              </Link>
              <Link href={`/enquiries/${e.id}/feasibility`} className="og-row-12" style={{ textDecoration: "none", color: "inherit" }}>
                <span className="og-badge og-badge--info">Check</span>
                <div><div className="og-small og-strong">Delivery feasibility</div><div className="og-cap og-faint">Backward schedule against free capacity</div></div>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
