// Login screen. Public route (see middleware.ts). Redirects away if already signed in.
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/lib/demo-accounts";
import LoginForm from "@/modules/common/components/LoginForm";
import LoginStage from "@/modules/common/components/LoginStage";

export const metadata = { title: "Sign in | OrderGate" };

export default async function LoginPage() {
  if ((await auth())?.user) redirect("/");
  return (
    <main className="login">
      <section className="login-form-side">
        <div className="og-row-12">
          <div className="og-brand-mark" style={{ width: 32, height: 32 }}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M2 5.5l6-3 6 3-6 3-6-3z" /><path d="M2 10.5l6 3 6-3" /></svg>
          </div>
          <span className="og-brand-name" style={{ fontSize: 17 }}>OrderGate</span>
        </div>
        <div className="og-stack-20">
          <div className="og-stack-6">
            <h1 className="og-page-title" style={{ fontSize: 28, lineHeight: "34px" }}>Sign in</h1>
            <p className="og-page-sub">Accept, decline or counter a buyer enquiry with the numbers in front of you.</p>
          </div>
          <LoginForm demo={DEMO_ACCOUNTS.map(({ email, name, label }) => ({ email, name, label }))} demoPassword={DEMO_PASSWORD} />
        </div>
        <p className="og-cap og-faint">CSE471 Group 03 · Modules 1 and 2</p>
      </section>
      <LoginStage />
    </main>
  );
}
