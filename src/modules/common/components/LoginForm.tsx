"use client";
// Login form (Common workflow 1). Uses a server action through useActionState so the
// password is never handled in client-side code beyond the form field itself.
import { useActionState } from "react";
import { loginAction, type LoginState } from "@/modules/common/auth-actions";

export default function LoginForm() {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(loginAction, {});
  return (
    <div className="og-stack-24">
      <form action={formAction} className="og-form-stack" noValidate>
        <div className="og-field">
          <label className="og-label" htmlFor="email">Work email</label>
          <input id="email" name="email" type="email" autoComplete="username" className="og-input" placeholder="you@factory.com" required />
        </div>
        <div className="og-field">
          <label className="og-label" htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" className="og-input" required />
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
    </div>
  );
}
