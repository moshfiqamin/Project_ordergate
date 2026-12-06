// MODULE 1 / FEATURE 1 - create form. Only roles with "enquiry.write" (Merchandiser) may open it.
import { redirect } from "next/navigation";
import { requireUser, roleCan } from "@/lib/rbac";
import { PageHeader } from "@/modules/common/components/Field";
import EnquiryForm from "@/modules/module1/enquiries/components/EnquiryForm";
import { listStyles, nextReference } from "@/modules/module1/enquiries/queries";

export default async function NewEnquiryPage() {
  const user = await requireUser();
  if (!roleCan(user.role, "enquiry.write")) redirect("/enquiries");
  const [styles, ref] = await Promise.all([listStyles(), nextReference()]);
  return (
    <div className="og-stack-16">
      <PageHeader title="New buyer enquiry" sub="Capture the buyer request and its size and colour split. The split must add up to the order quantity." />
      <EnquiryForm styles={styles} suggestedReference={ref} />
    </div>
  );
}
