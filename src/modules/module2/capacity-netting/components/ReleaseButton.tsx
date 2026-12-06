"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/modules/common/components/Toast";
import { releaseCapacityAction } from "../actions";

// Returns a reservation's minutes to the free pool (planner only; the server re-checks the role).
export default function ReleaseButton({ enquiryId }: { enquiryId: string }) {
  const toast = useToast(); const router = useRouter(); const [pending, start] = useTransition();
  return (
    <button className="og-btn og-btn--quiet-danger og-btn--sm" disabled={pending} onClick={() => confirm("Return these minutes to the free pool?") && start(async () => { const r = await releaseCapacityAction(enquiryId, "OPEN"); toast(r.ok ? "good" : "crit", r.ok ? (r.message ?? "Released") : "Not released", r.ok ? undefined : r.error); router.refresh(); })}>Release</button>
  );
}
