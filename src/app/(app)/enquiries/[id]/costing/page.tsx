// MODULE 3 / FEATURE 2 - price floor with live currency conversion, shown inside the enquiry (tab).
import { notFound } from "next/navigation";
import { requirePermission, roleCan } from "@/lib/rbac";
import { PageHeader } from "@/modules/common/components/Field";
import EnquiryTabs from "@/modules/module1/enquiries/components/EnquiryTabs";
import PriceFloorPanel from "@/modules/module3/price-floor/components/PriceFloorPanel";
import { getCostingPage } from "@/modules/module3/price-floor/queries";

export default async function EnquiryCostingPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("pricefloor.read");
  const { id } = await params;
  const data = await getCostingPage(id);
  if (!data) notFound();
  return (
    <div className="og-stack-16">
      <PageHeader title="Costing and price floor" sub={`${data.enquiry.style.name} against ${data.enquiry.reference}. The cheapest price per piece that still meets the margin policy, in USD.`} />
      <EnquiryTabs id={id} active="costing" />
      <PriceFloorPanel data={data} canRun={roleCan(user.role, "pricefloor.run")} />
    </div>
  );
}
