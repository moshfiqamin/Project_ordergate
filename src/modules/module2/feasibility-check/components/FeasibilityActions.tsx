"use client";
// Buttons under the verdict: record the check (everyone who may run it) and, for planners,
// hold / commit / release capacity. Each is a server action; the server re-checks everything.
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ClockCountdown, CheckCircle, ArrowUUpLeft, Notebook } from "@phosphor-icons/react";
import { useToast } from "@/modules/common/components/Toast";
import { recordFeasibilityRunAction } from "../actions";
import { commitHoldAction, releaseCapacityAction, reserveCapacityAction } from "@/modules/module2/capacity-netting/actions";

export default function FeasibilityActions({ enquiryId, feasible, canAllocate, hasHold, hasCommit }: { enquiryId: string; feasible: boolean; canAllocate: boolean; hasHold: boolean; hasCommit: boolean }) {
  const toast = useToast(); const router = useRouter(); const [pending, start] = useTransition();
  const go = (fn: () => Promise<{ ok: boolean; message?: string; error?: string }>) => start(async () => { const r = await fn(); toast(r.ok ? "good" : "crit", r.ok ? (r.message ?? "Done") : "Not done", r.ok ? undefined : r.error); router.refresh(); });
  return (
    <div className="og-wrap">
      <button className="og-btn og-btn--secondary" disabled={pending} onClick={() => go(() => recordFeasibilityRunAction(enquiryId))}><Notebook /> Record this check</button>
      {canAllocate && !hasCommit && <button className="og-btn og-btn--primary" disabled={pending || !feasible} onClick={() => go(() => reserveCapacityAction(enquiryId, "HELD"))}><ClockCountdown /> {hasHold ? "Refresh hold" : "Hold capacity"}</button>}
      {canAllocate && hasHold && <button className="og-btn og-btn--primary" disabled={pending} onClick={() => go(() => commitHoldAction(enquiryId))}><CheckCircle /> Confirm order (commit)</button>}
      {canAllocate && (hasHold || hasCommit) && <button className="og-btn og-btn--quiet-danger" disabled={pending} onClick={() => confirm("Return this enquiry's minutes to the free pool?") && go(() => releaseCapacityAction(enquiryId, "OPEN"))}><ArrowUUpLeft /> Release</button>}
    </div>
  );
}
