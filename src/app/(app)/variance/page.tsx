// "Post-Commitment Variance Review and Efficiency Learning Loop" - list of confirmed orders.
import Link from "next/link";
import { requirePermission } from "@/lib/rbac";
import { PageHeader } from "@/modules/common/components/Field";
import { Card, Table, money } from "@/modules/module3/shared/ui";
import { listOrders, mainCause } from "@/modules/module3/variance/service";

export default async function VariancePage() {
  await requirePermission("reports.run");
  const orders = await listOrders();
  return (
    <div className="og-stack-16">
      <PageHeader title="Post-Commitment Variance Review and Efficiency Learning Loop" sub="Confirmed orders: what was assumed against what was achieved." />
      <Card title="Confirmed orders">
        <Table columns={["Order", "Buyer", "Style", "Lines recorded", "Profit per piece", "Main cause"]} empty="No confirmed order yet."
          rows={orders.map((o) => [
            <Link key="l" className="og-mono og-strong" href={`/variance/${o.id}`}>{o.reference}</Link>, o.buyerName, o.style, `${o.recorded} of ${o.lines.length}`,
            o.economics ? <span key="p" className={`og-badge ${o.economics.lossMaking ? "og-badge--crit" : "og-badge--good"}`}>{money(o.economics.actualProfit)}{o.economics.lossMaking ? " loss" : ""}</span> : "-",
            mainCause(o),
          ])} />
      </Card>
    </div>
  );
}
