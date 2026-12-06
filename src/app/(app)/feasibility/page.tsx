// MODULE 2 / FEATURE 4 - pick any enquiry and run the backward-schedule check.
import Link from "next/link";
import { requireUser } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { fmtDay, toISODay } from "@/lib/dates";
import { PageHeader } from "@/modules/common/components/Field";
import FeasibilityPanel from "@/modules/module2/feasibility-check/components/FeasibilityPanel";

export default async function FeasibilityPage({ searchParams }: { searchParams: Promise<{ enquiry?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const list = await prisma.enquiry.findMany({ where: { status: { in: ["OPEN", "QUOTED", "DRAFT"] } }, orderBy: { shipmentDate: "asc" }, include: { style: true, bulletin: true } });
  const selected = sp.enquiry ?? list[0]?.id;
  return (
    <div className="og-stack-16">
      <PageHeader title="Delivery feasibility check" sub="Is there a production window, and which constraint closes it? Pick an enquiry." />
      <div className="og-wrap">
        {list.map((e) => (
          <Link key={e.id} href={`/feasibility?enquiry=${e.id}`} className={`og-chip${e.id === selected ? " is-on" : ""}`} style={{ height: 40, textDecoration: "none" }}>
            <span className="og-mono og-strong">{e.reference}</span><span className="og-faint">{e.style.code} · ship {fmtDay(toISODay(e.shipmentDate))}</span>{!e.bulletin && <span className="og-badge og-badge--warn og-badge--bare">no bulletin</span>}
          </Link>
        ))}
      </div>
      {selected ? <FeasibilityPanel enquiryId={selected} user={user} /> : <p className="og-muted">No open enquiries.</p>}
    </div>
  );
}
