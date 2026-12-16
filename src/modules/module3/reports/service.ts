// "Generate and Export Decision Reports": one shape for all four reports, so one table and one export.
import { prisma } from "@/lib/prisma";
import { addDays, parseDay, toISODay, today, weekStartSat } from "@/lib/dates";
import { loadPlanningContext } from "@/modules/common/planning-context";
import { lineWeeks } from "@/modules/module2/capacity-calendar/calc";
import { listOrders, mainCause } from "../variance/service";

export const REPORTS = { pipeline: "Enquiry pipeline", winloss: "Win and loss", utilisation: "Capacity utilisation", margin: "Margin variance" } as const;
export type ReportType = keyof typeof REPORTS;
export type Report = { type: ReportType; title: string; from: string; to: string; note: string; columns: string[]; rows: (string | number)[][]; summary: { label: string; value: string }[] };

export function parseRange(q: { type?: string; from?: string; to?: string }) {
  const type: ReportType = q.type && q.type in REPORTS ? (q.type as ReportType) : "pipeline";
  let from = parseDay(q.from ?? "") ?? addDays(today(), -90);
  let to = parseDay(q.to ?? "") ?? addDays(today(), 180);
  if (from > to) [from, to] = [to, from];
  if (to > addDays(from, 731)) to = addDays(from, 731);
  return { type, from: toISODay(from), to: toISODay(to) };
}

const DHAKA_MS = 6 * 3_600_000;
const day = (d: Date) => toISODay(new Date(d.getTime() + DHAKA_MS));

export async function buildReport(q: { type?: string; from?: string; to?: string }): Promise<Report> {
  const { type, from, to } = parseRange(q);
  const within = { gte: new Date(parseDay(from)!.getTime() - DHAKA_MS), lt: new Date(addDays(parseDay(to)!, 1).getTime() - DHAKA_MS) };
  const base = { type, title: REPORTS[type], from, to };

  if (type === "pipeline") {
    const list = await prisma.enquiry.findMany({ where: { createdAt: within }, orderBy: { reference: "asc" }, include: { style: true, quotations: { orderBy: { version: "desc" }, take: 1 } } });
    return {
      ...base, note: "Enquiries received in the range.",
      columns: ["Reference", "Buyer", "Style", "Quantity", "Target USD", "Ship date", "Status", "Latest quotation"],
      rows: list.map((e) => [e.reference, e.buyerName, e.style.code, e.quantity, Number(e.targetPricePerPc), toISODay(e.shipmentDate), e.status, e.quotations[0]?.reference ?? ""]),
      summary: (["OPEN", "QUOTED", "CONFIRMED", "LOST"] as const).map((s) => ({ label: s.toLowerCase(), value: String(list.filter((e) => e.status === s).length) })),
    };
  }

  if (type === "winloss") {
    const list = await prisma.quotation.findMany({ where: { status: { in: ["CONFIRMED", "LOST", "EXPIRED"] }, closedAt: within }, orderBy: { closedAt: "desc" }, include: { enquiry: true } });
    const won = list.filter((x) => x.status === "CONFIRMED");
    return {
      ...base, note: "Quotations decided in the range.",
      columns: ["Quotation", "Buyer", "Price USD", "Quantity", "Outcome", "Lost reason", "Closed"],
      rows: list.map((x) => [x.reference, x.enquiry.buyerName, Number(x.priceUsd), x.enquiry.quantity, x.status === "CONFIRMED" ? "Won" : x.status === "LOST" ? "Lost" : "Expired", x.lostReason ?? "", day(x.closedAt!)]),
      summary: [
        { label: "Won", value: String(won.length) }, { label: "Lost or expired", value: String(list.length - won.length) },
        { label: "Win rate", value: list.length ? `${Math.round((won.length / list.length) * 100)}%` : "-" },
        { label: "Won value", value: `$${Math.round(won.reduce((s, x) => s + Number(x.priceUsd) * x.enquiry.quantity, 0)).toLocaleString("en-US")}` },
      ],
    };
  }

  if (type === "utilisation") {
    const start = weekStartSat(parseDay(from)!), end = parseDay(to)!, now = new Date();
    const [plan, allocs] = await Promise.all([
      loadPlanningContext(),
      prisma.capacityAllocation.findMany({ where: { weekStart: { gte: start, lte: end }, OR: [{ status: "COMMITTED" }, { status: "HELD", expiresAt: { gt: now } }] } }),
    ]);
    const rows = plan.lines.filter((l) => l.active).map((l) => {
      const avail = lineWeeks(l, plan.ctx, start, addDays(weekStartSat(end), 6)).reduce((s, w) => s + w.minutes, 0);
      const sum = (st: string) => allocs.filter((a) => a.lineId === l.id && a.status === st).reduce((s, a) => s + a.minutes, 0);
      const committed = sum("COMMITTED"), held = sum("HELD");
      return { l, avail, committed, held };
    });
    const total = rows.reduce((s, r) => s + r.avail, 0), used = rows.reduce((s, r) => s + r.committed + r.held, 0);
    const share = (u: number, a: number) => (a ? Math.round((u / a) * 1000) / 10 : 0);
    return {
      ...base, note: "Whole factory weeks (Saturday to Friday) touching the range.",
      columns: ["Line", "Name", "Available min", "Committed min", "Held min", "Used %"],
      rows: rows.map((r) => [r.l.code, r.l.name, r.avail, r.committed, r.held, share(r.committed + r.held, r.avail)]),
      summary: [{ label: "Available minutes", value: total.toLocaleString("en-US") }, { label: "Committed or held", value: used.toLocaleString("en-US") }, { label: "Utilisation", value: `${share(used, total)}%` }],
    };
  }

  const orders = (await listOrders()).filter((o) => o.economics && o.confirmedAt >= within.gte && o.confirmedAt < within.lt);
  const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
  return {
    ...base, note: "Orders confirmed in the range that have actual production values.",
    columns: ["Order", "Buyer", "Price USD", "Planned profit/pc", "Actual profit/pc", "Order profit change USD", "Main cause"],
    rows: orders.map((o) => [o.reference, o.buyerName, o.priceUsd, r4(o.economics!.plannedProfit), r4(o.economics!.actualProfit), Math.round((o.economics!.actualProfit - o.economics!.plannedProfit) * o.quantity), mainCause(o)]),
    summary: [{ label: "Orders", value: String(orders.length) }, { label: "Loss-making", value: String(orders.filter((o) => o.economics!.lossMaking).length) }],
  };
}
