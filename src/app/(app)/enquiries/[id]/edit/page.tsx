import { notFound, redirect } from "next/navigation";
import { requireUser, roleCan } from "@/lib/rbac";
import { PageHeader } from "@/modules/common/components/Field";
import EnquiryForm from "@/modules/module1/enquiries/components/EnquiryForm";
import { getEnquiry, listStyles } from "@/modules/module1/enquiries/queries";

export default async function EditEnquiryPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  if (!roleCan(user.role, "enquiry.write")) redirect(`/enquiries/${id}`);
  const [e, styles] = await Promise.all([getEnquiry(id), listStyles()]);
  if (!e) notFound();
  return (
    <div className="og-stack-16">
      <PageHeader title={`Edit ${e.reference}`} sub="Changing quantity or ship date re-derives the bulletin minutes and the fabric dates." />
      <EnquiryForm styles={styles} suggestedReference={e.reference}
        initial={{ id: e.id, reference: e.reference, buyerName: e.buyerName, styleId: e.styleId, quantity: e.quantity, targetPricePerPc: e.price, shipmentDate: e.shipmentDate, cells: e.cells }} />
    </div>
  );
}
