// MODULE 1 / FEATURE 3 - operation bulletin for one enquiry.
import { notFound } from "next/navigation";
import { requireUser, roleCan } from "@/lib/rbac";
import { PageHeader } from "@/modules/common/components/Field";
import EnquiryTabs from "@/modules/module1/enquiries/components/EnquiryTabs";
import BulletinBuilder from "@/modules/module1/operation-bulletin/components/BulletinBuilder";
import { getBulletinPage } from "@/modules/module1/operation-bulletin/queries";

export default async function BulletinPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const data = await getBulletinPage(id);
  if (!data) notFound();
  const locked = data.enquiry.status === "CONFIRMED" || data.enquiry.status === "LOST";
  const readOnly = !roleCan(user.role, "bulletin.write") || locked;
  return (
    <div className="og-stack-16">
      <PageHeader title={`Operation bulletin · ${data.enquiry.style.name}`} sub={`${data.enquiry.style.code} built against ${data.enquiry.reference}. ${readOnly ? "Read only: only Industrial Engineers can change the bulletin." : "Pull operations from the library into an ordered list. The footer keeps a live total."}`} />
      <EnquiryTabs id={id} active="bulletin" />
      <BulletinBuilder enquiryId={id} quantity={data.enquiry.quantity} styleCategory={data.enquiry.style.category} library={data.library} initial={data.lines} readOnly={readOnly} />
    </div>
  );
}
