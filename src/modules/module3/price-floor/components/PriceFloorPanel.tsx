// =============================================================================
// MODULE 3 / FEATURE 2 - the Costing tab (server component): readiness checklist, the latest
// price-floor breakdown in BDT and USD, the exchange rate used (with a STALE warning) and history.
// =============================================================================
import Link from "next/link";
import { CheckCircle, WarningCircle, XCircle } from "@phosphor-icons/react/dist/ssr";
import { fmtDay, fmtDayDhaka } from "@/lib/dates";
import type { getCostingPage } from "../queries";
import CalculateButton from "./CalculateButton";

type Page = NonNullable<Awaited<ReturnType<typeof getCostingPage>>>;

const STATUS: Record<string, { label: string; tone: string; text: string }> = {
  ABOVE_FLOOR: { label: "Target covers the floor", tone: "good", text: "The buyer's target price is at or above the price floor, so the minimum margin is met." },
  BELOW_FLOOR: { label: "Target below the floor", tone: "warn", text: "The target still makes a profit but falls short of the minimum margin policy." },
  LOSS_MAKING: { label: "Target below cost", tone: "crit", text: "The target price does not cover cost and commission. Accepting it would lose money." },
};
const FIX_HREF = (id: string, fix: string) => (fix === "rate-cards" ? "/rate-cards" : fix === "enquiry" ? `/enquiries/${id}/edit` : `/enquiries/${id}/${fix}`);
const usd = (n: number) => `$${n.toFixed(4)}`;
const bdt = (n: number) => `৳${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function PriceFloorPanel({ data, canRun }: { data: Page; canRun: boolean }) {
  const latest = data.calcs[0];
  const ready = data.problems.length === 0;
  const s = latest ? STATUS[latest.status] : null;

  return (
    <div className="og-stack-16">
      {!ready && (
        <div className="og-strip og-strip--warn">
          <WarningCircle className="ic" weight="fill" />
          <div className="og-strip-body">
            <div className="og-strip-title">Not ready to calculate</div>
            <ul style={{ margin: "6px 0 0 18px" }}>
              {data.problems.map((p, i) => <li key={i}>{p.text} <Link href={FIX_HREF(data.enquiry.id, p.fix)}>Fix this</Link></li>)}
            </ul>
          </div>
        </div>
      )}

      {latest?.inputsChanged && (
        <div className="og-strip og-strip--info"><WarningCircle className="ic" weight="fill" /><div className="og-strip-body"><div className="og-strip-title">Inputs changed since this calculation</div>Prices, standard minutes or the rate card differ from what this result used. Calculate again to refresh it.</div></div>
      )}

      <div className="grid-2-1">
        <div className="og-card">
          <div className="og-card-head">
            <h2 className="og-h3">Price floor per piece</h2>
            {canRun && <div className="og-card-tools"><CalculateButton enquiryId={data.enquiry.id} label={latest ? "Recalculate" : "Calculate price floor"} /></div>}
          </div>
          {latest ? (
            <>
              <table className="og-table">
                <thead><tr><th>Cost line</th><th className="num">BDT</th><th className="num">USD</th></tr></thead>
                <tbody>
                  {latest.lines.map((l) => (
                    <tr key={l.key} className={l.key === "floor" || l.key === "cost" ? "og-strong" : undefined}>
                      <td>{l.label}</td><td className="num">{bdt(l.bdt)}</td><td className="num">{usd(l.usd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="og-card-foot og-small og-muted">Calculated {fmtDayDhaka(latest.createdAt)} by {latest.createdByName} for {latest.quantity.toLocaleString()} pcs at {latest.smv} SMV. The USD floor is rounded up to 4 decimals.</div>
            </>
          ) : (
            <div className="og-card-body og-small og-muted">{ready ? "No calculation yet. Calculate to build the floor from fabric, trims, making, overhead, commission, margin and freight." : "Complete the checklist above first."}</div>
          )}
        </div>

        <div className="og-stack-16">
          {latest && s && (
            <div className={`og-strip og-strip--${s.tone === "good" ? "good" : s.tone === "warn" ? "warn" : "crit"}`}>
              {s.tone === "good" ? <CheckCircle className="ic" weight="fill" /> : s.tone === "warn" ? <WarningCircle className="ic" weight="fill" /> : <XCircle className="ic" weight="fill" />}
              <div className="og-strip-body">
                <div className="og-strip-title">{s.label}</div>
                <div className="og-figure-sm">Floor {usd(latest.floorUsd)} vs target {usd(latest.targetUsd)}</div>
                <div>{s.text}</div>
                <div className="og-cap">Margin at the target price: {latest.marginAtTargetPct}% of price.</div>
              </div>
            </div>
          )}
          {latest && (
            <div className="og-card">
              <div className="og-card-head"><h2 className="og-h3">Exchange rate used</h2>{latest.fxStale ? <span className="og-badge og-badge--warn">Stale</span> : <span className="og-badge og-badge--good">Live</span>}</div>
              <div className="og-card-body og-stack-12">
                <div><div className="og-eyebrow">USD to BDT</div><div className="og-figure-sm">৳{latest.fxRate.toFixed(4)}</div></div>
                <dl className="og-kv">
                  <dt>Source</dt><dd>{latest.fxSource === "OPEN_ER_API" ? "open.er-api.com" : latest.fxSource}</dd>
                  <dt>Provider updated</dt><dd>{fmtDayDhaka(latest.fxSourceUpdatedAt)}</dd>
                  <dt>Rate card from</dt><dd>{fmtDay(latest.rateCardFrom)}</dd>
                </dl>
                {latest.fxStale && <p className="og-small og-muted">The live rate could not be fetched or is older than 36 hours, so the last stored rate was used. Treat this floor with care and recalculate when the service is back.</p>}
              </div>
            </div>
          )}
        </div>
      </div>

      {data.calcs.length > 1 && (
        <div className="og-card">
          <div className="og-card-head"><h2 className="og-h3">Calculation history</h2></div>
          <table className="og-table">
            <thead><tr><th>When</th><th>By</th><th className="num">Floor</th><th className="num">Target</th><th className="num">USD to BDT</th><th>Result</th></tr></thead>
            <tbody>
              {data.calcs.map((c) => (
                <tr key={c.id}>
                  <td>{fmtDayDhaka(c.createdAt)}</td><td>{c.createdByName}</td><td className="num">{usd(c.floorUsd)}</td><td className="num">{usd(c.targetUsd)}</td>
                  <td className="num">{c.fxRate.toFixed(2)}{c.fxStale && " (stale)"}</td><td>{STATUS[c.status].label}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
