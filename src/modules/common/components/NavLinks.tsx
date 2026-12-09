"use client";
// Sidebar links. Client component only because it needs usePathname() to mark the active page.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, Envelope, Gear, Factory, CalendarBlank, ChartBar, Path, UsersThree, ListChecks, Receipt } from "@phosphor-icons/react";
import type { NavGroup } from "@/modules/common/nav";

// Only the icons the menu uses are imported, so the client bundle stays small.
const ICONS: Record<string, React.ComponentType<{ size?: number; weight?: "regular" }>> = { House, Envelope, Gear, Factory, CalendarBlank, ChartBar, Path, UsersThree, ListChecks, Receipt };

export default function NavLinks({ groups }: { groups: NavGroup[] }) {
  const path = usePathname();
  return (
    <nav className="og-nav" aria-label="Main">
      {groups.map((g) => (
        <div key={g.title} style={{ display: "contents" }}>
          <div className="og-nav-group">{g.title}</div>
          {g.items.map((it) => {
            const Icon = ICONS[it.icon];
            const active = it.href === "/" ? path === "/" : path.startsWith(it.href);
            return (
              <Link key={it.href} href={it.href} className={`og-nav-item${active ? " is-active" : ""}`} aria-current={active ? "page" : undefined}>
                {Icon && <Icon size={16} weight="regular" />}
                <span>{it.label}</span>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
