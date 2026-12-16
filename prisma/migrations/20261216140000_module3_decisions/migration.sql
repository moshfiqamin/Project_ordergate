-- CreateEnum
CREATE TYPE "VerdictOutcome" AS ENUM ('ACCEPT', 'DECLINE', 'COUNTER_DATE', 'COUNTER_PRICE');

-- CreateEnum
CREATE TYPE "QuotationStatus" AS ENUM ('ISSUED', 'SUPERSEDED', 'CONFIRMED', 'LOST', 'EXPIRED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "BuyerResponse" AS ENUM ('PENDING', 'ACCEPTED', 'NEGOTIATING', 'REJECTED');

-- AlterTable
ALTER TABLE "FactorySettings" ADD COLUMN     "fxAlertThresholdPct" DECIMAL(5,2) NOT NULL DEFAULT 2,
ADD COLUMN     "holdWarningDays" INTEGER NOT NULL DEFAULT 2,
ADD COLUMN     "unansweredDays" INTEGER NOT NULL DEFAULT 3;

-- CreateTable
CREATE TABLE "Verdict" (
    "id" TEXT NOT NULL,
    "enquiryId" TEXT NOT NULL,
    "calcId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "outcome" "VerdictOutcome" NOT NULL,
    "constraint" TEXT NOT NULL,
    "headline" TEXT NOT NULL,
    "floorUsd" DECIMAL(10,4) NOT NULL,
    "targetUsd" DECIMAL(10,4) NOT NULL,
    "shipmentDate" DATE NOT NULL,
    "counterPriceUsd" DECIMAL(10,4),
    "counterShipDate" DATE,
    "assumptions" JSONB NOT NULL,
    "inputsHash" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Verdict_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VerdictOverride" (
    "id" TEXT NOT NULL,
    "enquiryId" TEXT NOT NULL,
    "verdictId" TEXT NOT NULL,
    "fromOutcome" "VerdictOutcome" NOT NULL,
    "toOutcome" "VerdictOutcome" NOT NULL,
    "approvedPriceUsd" DECIMAL(10,4),
    "reason" TEXT NOT NULL,
    "appliesToVersion" INTEGER NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VerdictOverride_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Quotation" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "enquiryId" TEXT NOT NULL,
    "verdictId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "priceUsd" DECIMAL(10,4) NOT NULL,
    "floorUsd" DECIMAL(10,4) NOT NULL,
    "shipmentDate" DATE NOT NULL,
    "validUntil" TIMESTAMP(3) NOT NULL,
    "status" "QuotationStatus" NOT NULL DEFAULT 'ISSUED',
    "buyerResponse" "BuyerResponse" NOT NULL DEFAULT 'PENDING',
    "buyerNote" TEXT,
    "lostReason" TEXT,
    "smv" DECIMAL(10,4) NOT NULL,
    "fxRateValue" DECIMAL(14,6) NOT NULL,
    "snapshot" JSONB NOT NULL,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),

    CONSTRAINT "Quotation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderActual" (
    "id" TEXT NOT NULL,
    "enquiryId" TEXT NOT NULL,
    "lineId" TEXT NOT NULL,
    "minutes" INTEGER NOT NULL,
    "assumedSmv" DECIMAL(10,4) NOT NULL,
    "assumedEfficiencyPct" DECIMAL(5,2) NOT NULL,
    "actualSmv" DECIMAL(10,4) NOT NULL,
    "actualEfficiencyPct" DECIMAL(5,2) NOT NULL,
    "note" TEXT,
    "recordedByName" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrderActual_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Alert" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "eventKey" TEXT NOT NULL,
    "enquiryId" TEXT,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "recipients" TEXT[],
    "emailStatus" TEXT NOT NULL DEFAULT 'NOT_CONFIGURED',
    "emailError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acknowledgedAt" TIMESTAMP(3),
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Verdict_enquiryId_version_key" ON "Verdict"("enquiryId", "version");

-- CreateIndex
CREATE INDEX "VerdictOverride_enquiryId_createdAt_idx" ON "VerdictOverride"("enquiryId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Quotation_reference_key" ON "Quotation"("reference");

-- CreateIndex
CREATE INDEX "Quotation_status_validUntil_idx" ON "Quotation"("status", "validUntil");

-- CreateIndex
CREATE UNIQUE INDEX "Quotation_enquiryId_version_key" ON "Quotation"("enquiryId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "OrderActual_enquiryId_lineId_key" ON "OrderActual"("enquiryId", "lineId");

-- CreateIndex
CREATE INDEX "Alert_resolvedAt_createdAt_idx" ON "Alert"("resolvedAt", "createdAt");

-- AddForeignKey
ALTER TABLE "Verdict" ADD CONSTRAINT "Verdict_enquiryId_fkey" FOREIGN KEY ("enquiryId") REFERENCES "Enquiry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Verdict" ADD CONSTRAINT "Verdict_calcId_fkey" FOREIGN KEY ("calcId") REFERENCES "PriceFloorCalc"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VerdictOverride" ADD CONSTRAINT "VerdictOverride_enquiryId_fkey" FOREIGN KEY ("enquiryId") REFERENCES "Enquiry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VerdictOverride" ADD CONSTRAINT "VerdictOverride_verdictId_fkey" FOREIGN KEY ("verdictId") REFERENCES "Verdict"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quotation" ADD CONSTRAINT "Quotation_enquiryId_fkey" FOREIGN KEY ("enquiryId") REFERENCES "Enquiry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quotation" ADD CONSTRAINT "Quotation_verdictId_fkey" FOREIGN KEY ("verdictId") REFERENCES "Verdict"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderActual" ADD CONSTRAINT "OrderActual_enquiryId_fkey" FOREIGN KEY ("enquiryId") REFERENCES "Enquiry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderActual" ADD CONSTRAINT "OrderActual_lineId_fkey" FOREIGN KEY ("lineId") REFERENCES "ProductionLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- hand-written guards Prisma cannot express
ALTER TABLE "VerdictOverride" ADD CONSTRAINT "override_reason_required" CHECK (char_length(btrim("reason")) >= 10);
ALTER TABLE "Quotation" ADD CONSTRAINT "quotation_price_positive" CHECK ("priceUsd" > 0);
ALTER TABLE "OrderActual" ADD CONSTRAINT "actual_positive" CHECK ("actualSmv" > 0 AND "actualEfficiencyPct" > 0);
CREATE UNIQUE INDEX "Alert_one_open_per_event" ON "Alert"("eventKey") WHERE "resolvedAt" IS NULL;
