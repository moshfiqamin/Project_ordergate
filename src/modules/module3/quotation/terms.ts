// What may be quoted from a verdict (and its override). Pure, shared by the screen and the service.
import type { Outcome } from "../verdict/calc";
import { toISODay } from "@/lib/dates";

type V = { outcome: Outcome; floorUsd: unknown; targetUsd: unknown; shipmentDate: Date; counterShipDate: Date | null; assumptions: unknown };
type O = { toOutcome: Outcome; approvedPriceUsd: unknown } | undefined;

export function quoteTerms(v: V, o: O): { ok: true; defaultPrice: number; minPrice: number; shipDate: string } | { ok: false; why: string } {
  const effective = o?.toOutcome ?? v.outcome;
  if (effective === "DECLINE") return { ok: false, why: "This verdict is Decline. A commercial manager must override it before it can be quoted." };
  const a = v.assumptions as { feasible: boolean; revisedShipDate: string | null };
  const shipDate = v.counterShipDate ? toISODay(v.counterShipDate) : a.feasible ? toISODay(v.shipmentDate) : a.revisedShipDate;
  if (!shipDate) return { ok: false, why: "No feasible production window exists. An override cannot create line capacity." };
  const floor = Number(v.floorUsd), target = Number(v.targetUsd);
  const approved = o?.toOutcome === "ACCEPT" && o.approvedPriceUsd != null ? Number(o.approvedPriceUsd) : null;
  const minPrice = approved !== null ? Math.min(floor, approved) : floor;
  const defaultPrice = approved ?? (effective === "COUNTER_PRICE" ? floor : target);
  return { ok: true, defaultPrice: Math.max(defaultPrice, minPrice), minPrice, shipDate };
}
