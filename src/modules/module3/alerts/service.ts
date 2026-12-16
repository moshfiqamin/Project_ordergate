// "Send Automated Alerts": find the current conditions, raise each once, resolve those that cleared,
// then email what has not been sent.
import { prisma } from "@/lib/prisma";
import { fmtDay } from "@/lib/dates";
import { mailReady, sendMail } from "@/lib/google";
import { getUsdBdt } from "../price-floor/fx";
import { expireHolds } from "../holds/service";
import { fxMoved, fxMovePct, holdExpiring, unanswered } from "./calc";
import { commercialEmails, raiseAlert, type NewAlert } from "./raise";

export async function scanAlerts(now = new Date()) {
  await expireHolds(now);
  const [settings, quotes, waiting, commercial] = await Promise.all([
    prisma.factorySettings.findUnique({ where: { id: 1 } }),
    prisma.quotation.findMany({ where: { status: "ISSUED" }, include: { enquiry: { include: { createdBy: true } } } }),
    prisma.enquiry.findMany({ where: { status: { in: ["OPEN", "DRAFT"] }, quotations: { none: {} } }, include: { createdBy: true } }),
    commercialEmails(prisma),
  ]);
  const found: NewAlert[] = [];
  const fx = quotes.length ? await getUsdBdt().catch(() => null) : null;
  for (const q of quotes) {
    const to = q.enquiry.createdBy.email;
    if (holdExpiring(q.validUntil, now, settings?.holdWarningDays ?? 2)) found.push({ type: "HOLD_EXPIRING", eventKey: `HOLD:${q.id}`, enquiryId: q.enquiryId, title: `Capacity hold for ${q.reference} is about to expire`, body: `The hold for ${q.enquiry.buyerName} ends on ${fmtDay(q.validUntil)}. Follow up with the buyer.`, recipients: [to] });
    const quoted = Number(q.fxRateValue);
    if (fx && fxMoved(quoted, fx.rate, Number(settings?.fxAlertThresholdPct ?? 2))) found.push({ type: "FX_DRIFT", eventKey: `FX:${q.id}`, enquiryId: q.enquiryId, title: `Exchange rate moved against ${q.reference}`, body: `Quoted at ${quoted.toFixed(2)} BDT per USD, now ${fx.rate.toFixed(2)} (${fxMovePct(quoted, fx.rate).toFixed(2)}%). Check the margin.`, recipients: [to, ...commercial] });
  }
  for (const e of waiting) {
    if (unanswered(e.createdAt, now, settings?.unansweredDays ?? 3)) found.push({ type: "UNANSWERED", eventKey: `UNANSWERED:${e.id}`, enquiryId: e.id, title: `${e.reference} has no quotation yet`, body: `${e.buyerName} is still waiting for an answer.`, recipients: [e.createdBy.email] });
  }
  for (const a of found) await raiseAlert(prisma, a);
  // resolve conditions that no longer hold (an unavailable rate must not resolve rate alerts)
  const types = fx || !quotes.length ? ["HOLD_EXPIRING", "UNANSWERED", "FX_DRIFT"] : ["HOLD_EXPIRING", "UNANSWERED"];
  await prisma.alert.updateMany({ where: { resolvedAt: null, type: { in: types }, eventKey: { notIn: found.map((f) => f.eventKey) } }, data: { resolvedAt: now } });
  await deliverPending();
  return found.length;
}

/** Email unsent alerts. ALERT_EMAIL_TO redirects all mail; the demo ".test" addresses are never mailed. */
export async function deliverPending() {
  if (!mailReady()) return;
  const pending = await prisma.alert.findMany({ where: { resolvedAt: null, emailStatus: { not: "SENT" } }, take: 20 });
  for (const a of pending) {
    const override = process.env.ALERT_EMAIL_TO?.trim();
    const to = override ? [override] : a.recipients.filter((r) => !r.endsWith(".test"));
    if (!to.length) continue;
    try {
      await sendMail(to, `[OrderGate] ${a.title}`, `${a.body}\n\nIntended for: ${a.recipients.join(", ")}`);
      await prisma.alert.update({ where: { id: a.id }, data: { emailStatus: "SENT", emailError: null } });
    } catch (e) {
      await prisma.alert.update({ where: { id: a.id }, data: { emailStatus: "FAILED", emailError: String(e).slice(0, 300) } });
    }
  }
}
