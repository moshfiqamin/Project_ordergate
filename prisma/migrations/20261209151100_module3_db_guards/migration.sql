-- =============================================================================
-- MODULE 3 DB GUARDS (features 1 and 2): rules Prisma's schema language cannot express.
-- =============================================================================

-- Feature 1: rates must be sane. Commission + margin are both % of FOB, so together they must stay
-- below 100 or the gross-up formula (cost / (1 - c - m)) would divide by zero or go negative.
ALTER TABLE "CostRateCard" ADD CONSTRAINT ratecard_rates_nonneg
  CHECK ("costMinuteRate" > 0 AND "overheadRatePerMin" >= 0 AND "freightPerPc" >= 0);
ALTER TABLE "CostRateCard" ADD CONSTRAINT ratecard_pct_range
  CHECK ("commissionPct" >= 0 AND "minMarginPct" >= 0 AND "commissionPct" + "minMarginPct" < 100);
ALTER TABLE "CostRateCard" ADD CONSTRAINT ratecard_currency
  CHECK ("freightCurrency" IN ('BDT', 'USD'));

-- Feature 2: an FX rate must be positive; prices must not be negative; currency is BDT or USD.
ALTER TABLE "FxRate" ADD CONSTRAINT fx_rate_positive CHECK ("rate" > 0);
ALTER TABLE "ConsumptionBasis" ADD CONSTRAINT fabric_price_nonneg CHECK ("fabricUnitPrice" IS NULL OR "fabricUnitPrice" >= 0);
ALTER TABLE "ConsumptionBasis" ADD CONSTRAINT fabric_price_currency CHECK ("fabricPriceCurrency" IN ('BDT', 'USD'));
ALTER TABLE "TrimItem" ADD CONSTRAINT trim_price_nonneg CHECK ("unitPrice" IS NULL OR "unitPrice" >= 0);
ALTER TABLE "TrimItem" ADD CONSTRAINT trim_price_currency CHECK ("priceCurrency" IN ('BDT', 'USD'));
ALTER TABLE "PriceFloorCalc" ADD CONSTRAINT calc_floor_positive CHECK ("floorUsd" > 0 AND "floorBdt" > 0 AND "fxRateValue" > 0);
