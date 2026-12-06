// Display helpers shared by enquiry screens (no database access here).
export const STATUS_BADGE: Record<string, string> = {
  DRAFT: "og-badge--neutral",
  OPEN: "og-badge--info",
  QUOTED: "og-badge--accent",
  CONFIRMED: "og-badge--good",
  LOST: "og-badge--crit",
};
export const DEFAULT_SIZES = ["S", "M", "L", "XL", "XXL"];
