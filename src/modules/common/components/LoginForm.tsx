"use client";
// Login form (Common workflow 1). Uses a server action through useActionState so the
// password is never handled in client-side code beyond the form field itself.
import { useActionState, useRef } from "react";
import { loginAction, type LoginState } from "@/modules/common/auth-actions";

type Demo = { email: string; name: string; label: string };

export default function LoginForm({ demo, demoPassword }: { demo: Demo[]; demoPassword: string }) {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(loginAction, {});
  const email = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);

  // One-click demo account: just fills the two fields; the user still presses Sign in.
  function fill(e: string) {
    if (email.current) email.current.value = e;
    if (password.current) password.current.value = demoPassword;
  }

  return (
    <div className="og-stack-24">
      <form action={formAction} className="og-form-stack" noValidate>
        <div className="og-field">
          <label className="og-label" htmlFor="email">Work email</label>
          <input ref={email} id="email" name="email" type="email" autoComplete="username" className="og-input" placeholder="you@factory.com" required />
        </div>
        <div className="og-field">
          <label className="og-label" htmlFor="password">Password</label>
          <input ref={password} id="password" name="password" type="password" autoComplete="current-password" className="og-input" required />
        </div>
        {state.error && (
          <div className="og-strip og-strip--crit" role="alert">
            <div className="og-strip-body">{state.error}</div>
          </div>
        )}
        <button className="og-btn og-btn--primary og-btn--lg" disabled={pending} type="submit">
          {pending ? "Signing in" : "Sign in"}
        </button>
      </form>

      <div className="og-stack-8">
        <div className="og-eyebrow">Local demo accounts</div>
        <div className="og-stack-6">
          {demo.map((d) => (
            <button key={d.email} type="button" className="role-chip" onClick={() => fill(d.email)}>
              <span className="og-strong" style={{ fontSize: 13 }}>{d.label}</span>
              <span className="og-cap og-faint">{d.name}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
