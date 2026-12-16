import Link from "next/link";
export default function Switcher({ active }: { active: "reports" | "alerts" }) {
  return (
    <div className="og-tabs">
      <Link className={`og-tab${active === "reports" ? " is-active" : ""}`} style={{ textDecoration: "none" }} href="/reports">Decision reports</Link>
      <Link className={`og-tab${active === "alerts" ? " is-active" : ""}`} style={{ textDecoration: "none" }} href="/alerts">Automated alerts</Link>
    </div>
  );
}
