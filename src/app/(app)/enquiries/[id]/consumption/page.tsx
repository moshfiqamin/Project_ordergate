// MODULE 1 / FEATURE 4 - fabric and trim consumption basis.
import { notFound } from "next/navigation";
import { requireUser, roleCan } from "@/lib/rbac";
import { PageHeader } from "@/modules/common/components/Field";
import EnquiryTabs from "@/modules/module1/enquiries/components/EnquiryTabs";
import ConsumptionForm from "@/modules/module1/consumption-basis/components/ConsumptionForm";
import { getConsumptionPage } from "@/modules/module1/consumption-basis/queries";

export default async function ConsumptionPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const d = await getConsumptionPage(id);
  if (!d) notFound();
  const readOnly = !roleCan(user.role, "consumption.write") || d.enquiry.status === "CONFIRMED" || d.enquiry.status === "LOST";
  const b = d.basis;
  return (
    <div className="og-stack-16">
      <PageHeader title="Consumption basis" sub={`${d.enquiry.style.name} against ${d.enquiry.reference}, ${d.enquiry.quantity.toLocaleString()} pcs. ${readOnly ? "Read only for your role." : ""}`} />
      <EnquiryTabs id={id} active="consumption" />
      <ConsumptionForm key={b ? b.fabricName + b.totalFabricRequired : "new"} enquiryId={id} quantity={d.enquiry.quantity} readOnly={readOnly} hasBulletin={d.hasBulletin}
        basis={b ? { latestFabricInhouse: b.latestFabricInhouse, orderFabricBy: b.orderFabricBy } : null}
        defaults={b
          ? { fabricName: b.fabricName, fabricUnit: b.fabricUnit, fabricConsumption: b.fabricConsumption, wastagePct: b.wastagePct, supplierLeadDays: b.supplierLeadDays, fabricUnitPrice: b.fabricUnitPrice, fabricPriceCurrency: b.fabricPriceCurrency, trims: b.trims.map((t) => ({ name: t.name, unit: t.unit, perPiece: t.perPiece, unitPrice: t.unitPrice, priceCurrency: t.priceCurrency })) }
          : { fabricName: "", fabricUnit: "PER_PIECE", fabricConsumption: "" as unknown as number, wastagePct: 5, supplierLeadDays: 30, fabricUnitPrice: null, fabricPriceCurrency: "BDT", trims: [] }} />
    </div>
  );
}
