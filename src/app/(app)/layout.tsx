// Authenticated shell: sidebar + top bar. requireUser() here is the server-side gate for
// every page inside the (app) group - an anonymous or deactivated user is sent to /login.
import { redirect } from "next/navigation";
import Link from "next/link";
import { SignOut } from "@phosphor-icons/react/dist/ssr";
import { requireUser, ROLE_LABEL } from "@/lib/rbac";
import { logoutAction } from "@/modules/common/auth-actions";
import { NAV } from "@/modules/common/nav";
import NavLinks from "@/modules/common/components/NavLinks";
import Crumbs from "@/modules/common/components/Crumbs";
import { ToastProvider } from "@/modules/common/components/Toast";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  let user;
  try {
    user = await requireUser();
  } catch {
    // clears a cookie whose user no longer exists/is inactive, then shows /login (no redirect loop)
    redirect("/api/auth/session-expired");
  }
  const groups = NAV.map((g) => ({ ...g, items: g.items.filter((i) => !i.roles || i.roles.includes(user.role)) })).filter((g) => g.items.length);
  const initials = user.name.split(" ").map((p) => p[0]).slice(0, 2).join("");

  return (
    <ToastProvider>
      <div className="app-shell">
        <aside className="og-sidebar">
          <Link href="/" className="og-brand" style={{ textDecoration: "none", color: "inherit" }}>
            <div className="og-brand-mark">
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M2 5.5l6-3 6 3-6 3-6-3z" /><path d="M2 10.5l6 3 6-3" /></svg>
            </div>
            <div className="og-brand-name">OrderGate</div>
            <span className="og-brand-env">Dev</span>
          </Link>
          <NavLinks groups={groups} />
          <div className="og-sidebar-foot">
            <div className="og-user">
              <div className="og-avatar">{initials}</div>
              <div className="og-grow">
                <div className="og-user-name">{user.name}</div>
                <div className="og-user-role">{ROLE_LABEL[user.role]}</div>
              </div>
              <form action={logoutAction}>
                <button className="og-icon-btn" aria-label="Sign out" title="Sign out"><SignOut size={15} /></button>
              </form>
            </div>
          </div>
        </aside>
        <div className="og-main">
          <header className="og-topbar">
            <Crumbs />
            <div className="og-top-actions">
              <span className="og-badge og-badge--accent og-badge--bare">{ROLE_LABEL[user.role]}</span>
              <div className="og-avatar">{initials}</div>
            </div>
          </header>
          <div className="app-page">{children}</div>
        </div>
      </div>
    </ToastProvider>
  );
}
