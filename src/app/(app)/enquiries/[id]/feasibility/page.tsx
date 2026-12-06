// MODULE 2 / FEATURE 4 - feasibility check shown inside the enquiry (tab).
import { requireUser } from "@/lib/rbac";
import { PageHeader } from "@/modules/common/components/Field";
import EnquiryTabs from "@/modules/module1/enquiries/components/EnquiryTabs";
import FeasibilityPanel from "@/modules/module2/feasibility-check/components/FeasibilityPanel";

export default async function EnquiryFeasibilityPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  return (
    <div className="og-stack-16">
      <PageHeader title="Delivery feasibility" sub="Works backwards from the required ship date through booking, packing, finishing, sewing, cutting and fabric lead time." />
      <EnquiryTabs id={id} active="feasibility" />
      <FeasibilityPanel enquiryId={id} user={user} />
    </div>
  );
}
