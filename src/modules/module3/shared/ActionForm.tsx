"use client";
// One form for every server action in these screens: pending state, error text, toast and refresh.
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/modules/common/components/Toast";
import type { ActionResult } from "@/lib/errors";

export default function ActionForm({ action, submit, variant = "primary", inline, children }: {
  action: (fd: FormData) => Promise<ActionResult<unknown>>; submit: string;
  variant?: "primary" | "secondary" | "quiet-danger"; inline?: boolean; children?: React.ReactNode;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <form className={inline ? "og-inline-form" : "og-form-stack"} onSubmit={(e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      start(async () => {
        const res = await action(fd);
        if (res.ok) { setError(""); toast("good", res.message ?? "Saved"); router.refresh(); }
        else { setError(res.error); toast("crit", "Not saved", res.error); }
      });
    }}>
      {children}
      {error && <div className="og-err" role="alert">{error}</div>}
      <div><button type="submit" className={`og-btn og-btn--${variant}${inline ? " og-btn--sm" : ""}`} disabled={pending}>{pending ? "Working..." : submit}</button></div>
    </form>
  );
}
