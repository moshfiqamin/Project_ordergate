// COMMON WORKFLOW 2 - user accounts and roles. Admin only (checked on the server).
import { redirect } from "next/navigation";
import { requireUser, roleCan, ROLE_LABEL } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { fmtDayDhaka } from "@/lib/dates";
import { PageHeader } from "@/modules/common/components/Field";
import { CreateUserForm, UserRowControls } from "@/modules/common/admin/UserAdmin";

export default async function UsersPage() {
  const me = await requireUser();
  if (!roleCan(me.role, "admin.users")) redirect("/");
  const users = await prisma.user.findMany({ orderBy: { createdAt: "asc" } });
  return (
    <div className="og-stack-16">
      <PageHeader title="Users and roles" sub="Create or deactivate accounts and assign roles. Access is enforced on the server for every screen and action." />
      <div className="grid-2-1">
        <div className="og-table-wrap"><table className="og-table">
          <thead><tr><th>Name</th><th>Email</th><th>Status</th><th>Created</th><th>Role and access</th></tr></thead>
          <tbody>{users.map((u) => (
            <tr key={u.id}><td className="og-strong">{u.name}</td><td>{u.email}</td>
              <td><span className={`og-badge ${u.active ? "og-badge--good" : "og-badge--crit"}`}>{u.active ? "active" : "deactivated"}</span></td><td>{fmtDayDhaka(u.createdAt)}</td>
              <td><UserRowControls id={u.id} role={u.role} active={u.active} isSelf={u.id === me.id} /><span className="og-cap og-faint">{ROLE_LABEL[u.role]}</span></td></tr>
          ))}</tbody></table></div>
        <div className="og-card"><div className="og-card-head"><h2 className="og-h3">New user</h2></div><div className="og-card-body"><CreateUserForm /></div></div>
      </div>
    </div>
  );
}
