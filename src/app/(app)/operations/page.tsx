// MODULE 1 / FEATURE 2 - Operation and SMV library: master list (left) + detail (right).
// The selected operation is kept in the URL (?op=<id>) so it can be bookmarked and shared.
import Link from "next/link";
import { MagnifyingGlass, Lock } from "@phosphor-icons/react/dist/ssr";
import { requireUser, roleCan } from "@/lib/rbac";
import { fmtDay } from "@/lib/dates";
import { listOperations, getOperation, operationFilterOptions } from "@/modules/module1/operation-library/queries";
import { NewOperationButton, EditMetaForm, NewVersionForm, ActiveToggle } from "@/modules/module1/operation-library/components/OperationForms";

type SP = { q?: string; category?: string; machine?: string; garment?: string; inactive?: string; op?: string };
const cap = (s: string) => s[0] + s.slice(1).toLowerCase();

export default async function OperationsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const canEdit = roleCan(user.role, "smv.write");
  const [ops, opts] = await Promise.all([listOperations({ ...sp, inactive: sp.inactive === "1" }), operationFilterOptions()]);
  const selectedId = sp.op ?? ops[0]?.id;
  const sel = selectedId ? await getOperation(selectedId) : null;
  const href = (patch: Partial<SP>) => { const p = new URLSearchParams(); Object.entries({ ...sp, ...patch }).forEach(([k, v]) => v && p.set(k, v)); return `/operations?${p}`; };

  return (
    <div className="og-card og-card--flat" style={{ display: "grid", gridTemplateColumns: "minmax(300px, 380px) minmax(0, 1fr)", overflow: "hidden", minHeight: "calc(100dvh - 108px)" }}>
      {/* ---------------- master list ---------------- */}
      <div style={{ borderRight: "1px solid var(--c-line)", display: "flex", flexDirection: "column" }}>
        <div style={{ padding: 16 }} className="og-stack-12">
          <div className="og-row"><h1 className="og-h2">Operations</h1><div style={{ marginLeft: "auto" }}>{canEdit && <NewOperationButton opts={opts} />}</div></div>
          <form className="og-stack-8" role="search">
            <label className="og-search" style={{ width: "100%" }}><MagnifyingGlass /><input name="q" defaultValue={sp.q} placeholder="Search by code or name" style={{ border: 0, background: "none", outline: "none", flex: 1, font: "inherit" }} /></label>
            <div className="og-row">
              <select name="category" defaultValue={sp.category ?? "ALL"} className="og-select" aria-label="Category"><option value="ALL">All categories</option>{["CUTTING", "SEWING", "FINISHING"].map((c) => <option key={c} value={c}>{cap(c)}</option>)}</select>
              <select name="machine" defaultValue={sp.machine ?? "ALL"} className="og-select" aria-label="Machine type"><option value="ALL">All machines</option>{opts.machines.map((m) => <option key={m}>{m}</option>)}</select>
            </div>
            <div className="og-row">
              <select name="garment" defaultValue={sp.garment ?? "ALL"} className="og-select" aria-label="Garment category"><option value="ALL">All garments</option>{opts.garments.map((m) => <option key={m}>{m}</option>)}</select>
              <label className="og-row og-small og-muted" style={{ whiteSpace: "nowrap" }}><input type="checkbox" name="inactive" value="1" defaultChecked={sp.inactive === "1"} /> Inactive</label>
              <button className="og-btn og-btn--secondary og-btn--sm">Apply</button>
            </div>
          </form>
          <p className="og-cap og-faint">{ops.length} operations</p>
        </div>
        <div className="og-list" style={{ borderTop: "1px solid var(--c-line)", flex: 1, overflow: "auto" }}>
          {ops.map((o) => (
            <Link key={o.id} href={href({ op: o.id })} className={`og-list-item${o.id === selectedId ? " is-active" : ""}`} style={{ textDecoration: "none", color: "inherit" }}>
              <div className="og-thumb og-thumb--36">{/* eslint-disable-next-line @next/next/no-img-element */}{o.imageUrl && <img src={o.imageUrl} alt="" />}</div>
              <div className="og-grow"><div className="og-list-t" style={{ opacity: o.active ? 1 : 0.5 }}>{o.name}</div><div className="og-list-s">{o.code} · {o.machineType}</div></div>
              <span className="og-mono og-strong">{o.currentSmv?.toFixed(2)}</span>
            </Link>
          ))}
          {ops.length === 0 && <p className="og-small og-muted" style={{ padding: 16 }}>No operations match these filters.</p>}
        </div>
      </div>

      {/* ---------------- detail ---------------- */}
      <div style={{ padding: 24, background: "var(--c-page)" }} className="og-stack-16">
        {!sel ? <p className="og-muted">Select an operation.</p> : (
          <>
            <div className="og-row-top">
              <div className="og-thumb og-thumb--72">{/* eslint-disable-next-line @next/next/no-img-element */}{sel.imageUrl && <img src={sel.imageUrl} alt="" />}</div>
              <div className="og-grow og-stack-6">
                <div className="og-wrap"><span className="og-code">{sel.code}</span><span className="og-badge og-badge--neutral">{cap(sel.category)}</span><span className={`og-badge ${sel.active ? "og-badge--good" : "og-badge--crit"}`}>{sel.active ? "Active" : "Inactive"}</span></div>
                <h2 className="og-page-title">{sel.name}</h2>
                <p className="og-small og-muted">{sel.machineType} · applies to {sel.garmentCategory}</p>
              </div>
              {canEdit && <ActiveToggle id={sel.id} active={sel.active} />}
            </div>
            <div className="og-lock"><Lock /><span><strong>SMVs are never overwritten.</strong> A change issues a new version with its own effective date. Bulletins and estimates stay bound to the version they were built on, so a past estimate can always be reproduced. {canEdit ? "" : "Editing is restricted to the Industrial Engineer role."}</span></div>
            <div className="grid-2-1">
              <div className="og-stack-16">
                <div className="og-card">
                  <div className="og-card-head"><h3 className="og-h3">Operation master</h3></div>
                  <div className="og-card-body">
                    {canEdit
                      ? <EditMetaForm key={sel.id + sel.name} opts={opts} op={{ id: sel.id, name: sel.name, category: sel.category, machineType: sel.machineType, garmentCategory: sel.garmentCategory, description: sel.description ?? "" }} />
                      : <dl className="og-kv"><dt>Operation code</dt><dd>{sel.code}</dd><dt>Machine type</dt><dd>{sel.machineType}</dd><dt>Garment category</dt><dd>{sel.garmentCategory}</dd></dl>}
                  </div>
                </div>
                {canEdit && sel.versions[0] && (
                  <div className="og-card">
                    <div className="og-card-head"><h3 className="og-h3">Issue a new SMV version</h3></div>
                    <div className="og-card-body"><NewVersionForm key={sel.id + sel.versions.length} operationId={sel.id} currentSmv={sel.versions[0].smv} lastEffective={sel.versions[0].effectiveFrom} /></div>
                  </div>
                )}
              </div>
              <div className="og-stack-16">
                <div className="og-card"><div className="og-card-body og-row-16">
                  <div><div className="og-small og-muted">Current SMV</div><div className="og-figure">{sel.versions[0]?.smv.toFixed(2)} <span className="og-unit">min</span></div></div>
                  <div><div className="og-small og-muted">Used in</div><div className="og-figure">{sel.usedInBulletins} <span className="og-unit">bulletins</span></div></div>
                </div></div>
                <div className="og-card">
                  <div className="og-card-head"><h3 className="og-h3">SMV history</h3><span className="og-badge og-badge--neutral">{sel.versions.length} versions</span></div>
                  <div className="og-card-body og-timeline">
                    {sel.versions.map((v) => (
                      <div key={v.id} className={`og-tl-item${v.current ? " is-current" : ""}`}>
                        <span className="og-tl-dot" />
                        <div className="og-tl-body">
                          <div className="og-row"><span className="og-strong">v{v.version}{v.current ? " (current)" : ""}</span>{v.usedBy > 0 && <span className="og-badge og-badge--good og-badge--bare">in use</span>}</div>
                          <div className="og-delta">{v.previousSmv !== null && <span className="from">{v.previousSmv.toFixed(2)}</span>}<span className="to">{v.smv.toFixed(2)} min</span></div>
                          <div className="og-cap og-faint">Effective {fmtDay(v.effectiveFrom)}{v.effectiveTo ? `, until ${fmtDay(v.effectiveTo)}` : ""} · {v.createdByName}</div>
                          {v.note && <div className="og-cap og-muted">{v.note}</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
