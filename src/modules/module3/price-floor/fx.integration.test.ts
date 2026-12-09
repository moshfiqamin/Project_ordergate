// Integration test for the exchange-rate chooser against the REAL database, with an injected fetcher
// (no network). Covers: fresh fetch is stored, failed fetch falls back to the stored rate marked STALE,
// a malformed answer is treated as a failure, and a recent rate is reused without calling the provider.
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { getUsdBdt } from "./fx";

const T0 = new Date("2031-01-01T12:00:00Z"); // far-future "now" so no real stored row is "recent"
const good = (rate: number, unix: number) => async () => ({ result: "success", time_last_update_unix: unix, rates: { BDT: rate } });
const created: string[] = [];

afterAll(async () => {
  await prisma.fxRate.deleteMany({ where: { id: { in: created } } });
  await prisma.$disconnect();
});

describe("getUsdBdt", () => {
  it("stores a good live rate and reports it fresh", async () => {
    const unix = Math.floor(T0.getTime() / 1000) - 3600;
    const r = await getUsdBdt({ fetcher: good(131.5, unix), now: T0 });
    created.push(r.id);
    expect(r.rate).toBe(131.5);
    expect(r.stale).toBe(false);
  });

  it("reuses a rate fetched in the last hour without calling the provider", async () => {
    let calls = 0;
    const r = await getUsdBdt({ fetcher: async () => { calls++; return {}; }, now: new Date(T0.getTime() + 10 * 60_000) });
    expect(calls).toBe(0);
    expect(r.rate).toBe(131.5);
  });

  it("falls back to the last stored rate, marked stale, when the fetch fails", async () => {
    const r = await getUsdBdt({ fetcher: async () => { throw new Error("offline"); }, now: new Date(T0.getTime() + 3 * 3_600_000) });
    expect(r.stale).toBe(true);
    expect(r.rate).toBe(131.5);
    expect(r.staleReason).toMatch(/last stored rate/i);
  });

  it("treats an out-of-range answer as a failed fetch (stale fallback, nothing stored)", async () => {
    const before = await prisma.fxRate.count();
    const r = await getUsdBdt({ fetcher: good(9999, 1_900_000_000), now: new Date(T0.getTime() + 3 * 3_600_000) });
    expect(r.stale).toBe(true);
    expect(await prisma.fxRate.count()).toBe(before);
  });

  it("flags provider data older than 36 hours as stale even when the fetch worked", async () => {
    const now = new Date(T0.getTime() + 48 * 3_600_000);
    const old = Math.floor(T0.getTime() / 1000) - 40 * 3600;
    const r = await getUsdBdt({ fetcher: good(128.25, old), now });
    created.push(r.id);
    expect(r.stale).toBe(true);
  });
});
