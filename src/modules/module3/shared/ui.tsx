// Small server-side pieces shared by these screens.
export function Strip({ tone, title, children }: { tone: "info" | "good" | "warn" | "crit"; title?: string; children: React.ReactNode }) {
  return <div className={`og-strip og-strip--${tone}`}><div className="og-strip-body">{title && <div className="og-strip-title">{title}</div>}<div>{children}</div></div></div>;
}
export function Card({ title, tools, children }: { title: string; tools?: React.ReactNode; children: React.ReactNode }) {
  return <section className="og-card"><div className="og-card-head"><h2 className="og-h3">{title}</h2>{tools && <div className="og-card-tools">{tools}</div>}</div><div className="og-card-body og-stack-12">{children}</div></section>;
}
export function Table({ columns, rows, empty }: { columns: string[]; rows: React.ReactNode[][]; empty: string }) {
  if (!rows.length) return <p className="og-small og-muted">{empty}</p>;
  return (
    <div className="og-table-wrap"><table className="og-table">
      <thead><tr>{columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>{r.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody>
    </table></div>
  );
}
export const money = (v: unknown) => `$${Number(v).toFixed(4)}`;
export const when = (d: Date) => d.toLocaleString("en-GB", { timeZone: "Asia/Dhaka", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
