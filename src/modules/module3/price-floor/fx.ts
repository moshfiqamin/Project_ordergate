import "server-only";
// =============================================================================
// MODULE 3 / FEATURE 2 - live USD -> BDT rate from the ExchangeRate open endpoint (open.er-api.com).
//
//   1. a rate fetched in the last hour is reused (we do not hammer a free API)
//   2. otherwise fetch live (5 second timeout) and VALIDATE the response
//   3. every good rate is stored, so a calculation can point at the exact row it used
//   4. if the fetch fails, the last stored rate is used and flagged STALE (never silently)
//   5. no stored rate at all -> a clear error (we never invent a rate)
// The network call happens OUTSIDE any database transaction. Rules live in fx-calc.ts.
// =============================================================================
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/errors";
import { FX_REUSE_MINUTES, isFxStale, parseFxPayload } from "./fx-calc";

export const FX_URL = "https://open.er-api.com/v6/latest/USD";
const SOURCE = "OPEN_ER_API";

/** Returns the provider JSON. Injectable so tests never touch the network. */
export type FxFetcher = () => Promise<unknown>;

const liveFetcher: FxFetcher = async () => {
  const res = await fetch(FX_URL, { signal: AbortSignal.timeout(5000), cache: "no-store" });
  if (!res.ok) throw new Error(`ExchangeRate API answered ${res.status}`);
  return res.json();
};

export type FxChoice = {
  id: string;
  rate: number;
  stale: boolean;
  source: string;
  sourceUpdatedAt: Date;
  /** Why the rate is stale, shown to the user. Undefined when fresh. */
  staleReason?: string;
};

export async function getUsdBdt(opts: { fetcher?: FxFetcher; now?: Date } = {}): Promise<FxChoice> {
  const now = opts.now ?? new Date();
  const fetcher = opts.fetcher ?? liveFetcher;

  // 1. recent live rate? reuse it
  const recent = await prisma.fxRate.findFirst({ where: { source: SOURCE, fetchedAt: { gt: new Date(now.getTime() - FX_REUSE_MINUTES * 60_000) } }, orderBy: { fetchedAt: "desc" } });
  if (recent) return choice(recent, false, now);

  // 2. fetch live and validate
  let failure = "";
  try {
    const parsed = parseFxPayload(await fetcher());
    if (!parsed) failure = "The exchange-rate service returned an unusable answer.";
    else {
      // unique (quote, source, sourceUpdatedAt): two simultaneous runs cannot create duplicates
      const row = await prisma.fxRate.upsert({
        where: { quote_source_sourceUpdatedAt: { quote: "BDT", source: SOURCE, sourceUpdatedAt: parsed.sourceUpdatedAt } },
        create: { quote: "BDT", rate: parsed.rate, source: SOURCE, sourceUpdatedAt: parsed.sourceUpdatedAt, fetchedAt: now },
        update: { fetchedAt: now },
      });
      return choice(row, false, now);
    }
  } catch (e) {
    failure = e instanceof Error && e.name === "TimeoutError" ? "The exchange-rate service did not answer in time." : "The exchange-rate service could not be reached.";
  }

  // 3. fall back to the last stored rate, clearly marked stale
  const last = await prisma.fxRate.findFirst({ orderBy: { sourceUpdatedAt: "desc" } });
  if (!last) throw new AppError(`${failure} No earlier rate is stored, so a price floor cannot be calculated yet. Try again shortly.`, "CONFLICT");
  return choice(last, true, now, failure);
}

function choice(row: { id: string; rate: unknown; source: string; sourceUpdatedAt: Date }, fetchFailed: boolean, now: Date, reason?: string): FxChoice {
  const stale = isFxStale({ fetchFailed, sourceUpdatedAt: row.sourceUpdatedAt, now });
  return {
    id: row.id, rate: Number(row.rate), stale, source: row.source, sourceUpdatedAt: row.sourceUpdatedAt,
    staleReason: stale ? (reason ? `${reason} Showing the last stored rate.` : "The stored rate is older than 36 hours.") : undefined,
  };
}
