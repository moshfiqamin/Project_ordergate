-- =============================================================================
-- DB GUARDS: rules that Prisma's schema language cannot express.
-- These make the important business rules impossible to break even if someone
-- bypasses the application and writes SQL directly.
-- =============================================================================

-- Needed so an EXCLUDE constraint can mix "=" on text with "&&" on ranges.
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Module 1 / F2: the system rejects non-positive SMVs.
ALTER TABLE "OperationSmvVersion"
  ADD CONSTRAINT smv_positive CHECK ("smv" > 0);

-- Module 1 / F2: versions of the same operation may never have overlapping
-- effective periods (rejects "an effective date that conflicts with an existing one").
-- effectiveTo is exclusive; NULL means open-ended (the current version).
ALTER TABLE "OperationSmvVersion"
  ADD CONSTRAINT smv_no_overlap
  EXCLUDE USING gist (
    "operationId" WITH =,
    daterange("effectiveFrom", COALESCE("effectiveTo", 'infinity'::date), '[)') WITH &&
  );

-- Module 1 / F1: quantities and prices must be sane.
ALTER TABLE "Enquiry" ADD CONSTRAINT enquiry_qty_positive CHECK ("quantity" > 0);
ALTER TABLE "Enquiry" ADD CONSTRAINT enquiry_price_positive CHECK ("targetPricePerPc" > 0);
ALTER TABLE "EnquiryBreakdown" ADD CONSTRAINT breakdown_qty_nonneg CHECK ("quantity" >= 0);

-- Module 2 / F1: a line needs a real crew and shift.
ALTER TABLE "ProductionLine" ADD CONSTRAINT line_operators_positive CHECK ("operatorCount" > 0);
ALTER TABLE "ProductionLine" ADD CONSTRAINT line_hours_range CHECK ("hoursPerDay" > 0 AND "hoursPerDay" <= 24);
ALTER TABLE "EfficiencyRevision" ADD CONSTRAINT efficiency_range CHECK ("efficiencyPct" > 0 AND "efficiencyPct" <= 100);

-- Module 2 / F2: exception end cannot be before start.
ALTER TABLE "CalendarException" ADD CONSTRAINT exception_dates_ordered CHECK ("endDate" >= "startDate");

-- Module 2 / F3: never reserve a negative number of minutes.
ALTER TABLE "CapacityAllocation" ADD CONSTRAINT allocation_minutes_nonneg CHECK ("minutes" >= 0);
