import "server-only";
// =============================================================================
// MODULE 3 / FEATURE 2 - gathers every input of the price floor from the database.
// Used by the calculate action (inside its transaction) and by the page (to show what is missing and
// whether the inputs changed since the last calculation). Never reads a price as zero when it is blank.
// =============================================================================
import { createHash } from "node:crypto";
import type { Tx } from "@/lib/prisma";
import { toISODay } from "@/lib/dates";
import { fabricPerPiece } from "@/modules/module1/consumption-basis/calc";
import { pickRateCard } from "../cost-rate-cards/calc";
import { missingPrices, stableStringify, type Currency, type FloorInput } from "./calc";

export type CalcInputs = Omit<FloorInput, "usdBdt">;

export type Gathered =
  | { ok: true; inputs: CalcInputs; snapshot: Record<string, unknown>; hash: string; rateCardId: string; smv: number; quantity: number; enquiryId: string }
  | { ok: false; problems: { text: string; fix: "bulletin" | "consumption" | "rate-cards" | "enquiry" }[] };

export async function gatherInputs(tx: Tx, enquiryId: string, asOf: string): Promise<Gathered> {
  const e = await tx.enquiry.findUnique({ where: { id: enquiryId }, include: { bulletin: true, consumption: { include: { trims: { orderBy: { name: "asc" } } } } } });
  if (!e) return { ok: false, problems: [{ text: "Enquiry not found.", fix: "enquiry" }] };

  const problems: { text: string; fix: "bulletin" | "consumption" | "rate-cards" | "enquiry" }[] = [];
  if (e.currency !== "USD") problems.push({ text: `The target price is in ${e.currency}. The price floor is compared in USD, so the enquiry must be priced in USD.`, fix: "enquiry" });
  if (!e.bulletin || Number(e.bulletin.totalSmv) <= 0) problems.push({ text: "No operation bulletin yet, so the standard minutes are unknown.", fix: "bulletin" });
  if (!e.consumption) problems.push({ text: "No fabric and trim consumption basis recorded yet.", fix: "consumption" });
  else {
    const missing = missingPrices({ fabricPrice: e.consumption.fabricUnitPrice === null ? null : Number(e.consumption.fabricUnitPrice), trims: e.consumption.trims.map((t) => ({ name: t.name, price: t.unitPrice === null ? null : Number(t.unitPrice) })) });
    if (missing.length) problems.push({ text: `Enter the missing price${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}.`, fix: "consumption" });
  }
  const cards = (await tx.costRateCard.findMany({ orderBy: { effectiveFrom: "desc" } })).map((c) => ({ ...c, effectiveFromISO: toISODay(c.effectiveFrom), effectiveFrom: toISODay(c.effectiveFrom) }));
  const card = pickRateCard(cards, asOf);
  if (!card) problems.push({ text: cards.length ? `No rate card is in force on ${asOf}. The first one starts on ${cards[cards.length - 1].effectiveFrom}.` : "No cost rate card exists yet.", fix: "rate-cards" });
  if (problems.length || !e.bulletin || !e.consumption || !card) return { ok: false, problems };

  const c = e.consumption;
  const inputs: CalcInputs = {
    smv: Number(e.bulletin.totalSmv),
    // derived from the raw consumption, NOT the stored per-piece figure (which is rounded to 4 decimals)
    fabricPerPiece: fabricPerPiece(c.fabricUnit, Number(c.fabricConsumption)), wastagePct: Number(c.wastagePct),
    fabricPrice: Number(c.fabricUnitPrice), fabricCurrency: c.fabricPriceCurrency as Currency,
    trims: c.trims.map((t) => ({ name: t.name, perPiece: Number(t.perPiece), price: Number(t.unitPrice), currency: t.priceCurrency as Currency })),
    costMinuteRate: Number(card.costMinuteRate), overheadRatePerMin: Number(card.overheadRatePerMin),
    commissionPct: Number(card.commissionPct), minMarginPct: Number(card.minMarginPct),
    freightPerPc: Number(card.freightPerPc), freightCurrency: card.freightCurrency as Currency,
    targetPriceUsd: Number(e.targetPricePerPc),
  };
  // The snapshot stored with the calculation. The hash lets the page say "inputs changed since this calculation".
  const snapshot = { ...inputs, quantity: e.quantity, rateCardId: card.id, rateCardEffectiveFrom: card.effectiveFromISO, fabricName: c.fabricName, asOf };
  const hash = createHash("sha256").update(stableStringify({ ...inputs, rateCardId: card.id })).digest("hex");
  return { ok: true, inputs, snapshot, hash, rateCardId: card.id, smv: inputs.smv, quantity: e.quantity, enquiryId };
}
