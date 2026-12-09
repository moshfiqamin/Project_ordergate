// =============================================================================
// MODULE 3 / FEATURE 2 - exchange-rate rules (pure). The network call lives in fx.ts so these
// rules can be unit-tested with no internet.
//
// Source: https://open.er-api.com/v6/latest/USD  ->  { result, time_last_update_unix, rates: { BDT } }
// The provider refreshes once a day, so "stale" is judged on the PROVIDER's own timestamp.
// =============================================================================

/** 1 USD buys between these many BDT. Anything outside is treated as a corrupt response. */
export const FX_SANITY_RANGE = { min: 80, max: 200 };

/** Provider data older than this is flagged stale (36h: a daily feed is up to ~24h old when healthy). */
export const FX_STALE_AFTER_HOURS = 36;

/** A rate fetched less than this long ago is reused instead of calling the provider again. */
export const FX_REUSE_MINUTES = 60;

export type ParsedFx = { rate: number; sourceUpdatedAt: Date };

/** Validate the provider JSON. Returns the usable numbers or null when anything looks wrong. */
export function parseFxPayload(json: unknown): ParsedFx | null {
  const j = json as { result?: unknown; time_last_update_unix?: unknown; rates?: { BDT?: unknown } } | null;
  if (!j || j.result !== "success") return null;
  const rate = j.rates?.BDT;
  if (typeof rate !== "number" || !Number.isFinite(rate)) return null;
  if (rate < FX_SANITY_RANGE.min || rate > FX_SANITY_RANGE.max) return null;
  const ts = j.time_last_update_unix;
  if (typeof ts !== "number" || !Number.isFinite(ts) || ts <= 0) return null;
  return { rate, sourceUpdatedAt: new Date(ts * 1000) };
}

/** Stale when the live fetch failed, or the provider's data is older than the threshold. */
export function isFxStale(a: { fetchFailed: boolean; sourceUpdatedAt: Date; now: Date }): boolean {
  if (a.fetchFailed) return true;
  return a.now.getTime() - a.sourceUpdatedAt.getTime() > FX_STALE_AFTER_HOURS * 3_600_000;
}
