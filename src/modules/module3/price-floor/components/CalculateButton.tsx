"use client";
// MODULE 3 / FEATURE 2 - the "Calculate price floor" button (client): calls the server action and toasts the result.
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Calculator } from "@phosphor-icons/react";
import { useToast } from "@/modules/common/components/Toast";
import { calculatePriceFloorAction } from "../actions";

export default function CalculateButton({ enquiryId, label }: { enquiryId: string; label: string }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  return (
    <button className="og-btn og-btn--primary" disabled={pending} onClick={() => start(async () => {
      const res = await calculatePriceFloorAction(enquiryId);
      if (res.ok) { toast(res.data.stale ? "warn" : "good", res.message ?? "Done", res.data.stale ? "The live exchange rate was unavailable. The last stored rate is marked stale." : undefined); router.refresh(); }
      else toast("crit", "Not calculated", res.error);
    })}>
      <Calculator /> {pending ? "Fetching rate and calculating" : label}
    </button>
  );
}
