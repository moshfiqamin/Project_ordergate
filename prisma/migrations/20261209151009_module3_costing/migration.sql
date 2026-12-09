-- CreateEnum
CREATE TYPE "PriceStatus" AS ENUM ('ABOVE_FLOOR', 'BELOW_FLOOR', 'LOSS_MAKING');

-- AlterTable
ALTER TABLE "ConsumptionBasis" ADD COLUMN     "fabricPriceCurrency" TEXT NOT NULL DEFAULT 'BDT',
ADD COLUMN     "fabricUnitPrice" DECIMAL(12,4);

-- AlterTable
ALTER TABLE "TrimItem" ADD COLUMN     "priceCurrency" TEXT NOT NULL DEFAULT 'BDT',
ADD COLUMN     "unitPrice" DECIMAL(12,4);

-- CreateTable
CREATE TABLE "CostRateCard" (
    "id" TEXT NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "costMinuteRate" DECIMAL(10,4) NOT NULL,
    "overheadRatePerMin" DECIMAL(10,4) NOT NULL,
    "commissionPct" DECIMAL(5,2) NOT NULL,
    "freightPerPc" DECIMAL(10,4) NOT NULL,
    "freightCurrency" TEXT NOT NULL DEFAULT 'BDT',
    "minMarginPct" DECIMAL(5,2) NOT NULL,
    "note" TEXT,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CostRateCard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FxRate" (
    "id" TEXT NOT NULL,
    "quote" TEXT NOT NULL DEFAULT 'BDT',
    "rate" DECIMAL(14,6) NOT NULL,
    "source" TEXT NOT NULL,
    "sourceUpdatedAt" TIMESTAMP(3) NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FxRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriceFloorCalc" (
    "id" TEXT NOT NULL,
    "enquiryId" TEXT NOT NULL,
    "rateCardId" TEXT NOT NULL,
    "fxRateId" TEXT NOT NULL,
    "fxStale" BOOLEAN NOT NULL,
    "fxRateValue" DECIMAL(14,6) NOT NULL,
    "asOfDate" DATE NOT NULL,
    "quantity" INTEGER NOT NULL,
    "smv" DECIMAL(10,4) NOT NULL,
    "inputs" JSONB NOT NULL,
    "lines" JSONB NOT NULL,
    "inputsHash" TEXT NOT NULL,
    "floorBdt" DECIMAL(14,4) NOT NULL,
    "floorUsd" DECIMAL(10,4) NOT NULL,
    "targetUsd" DECIMAL(10,4) NOT NULL,
    "marginAtTargetPct" DECIMAL(8,2) NOT NULL,
    "status" "PriceStatus" NOT NULL,
    "calcVersion" INTEGER NOT NULL DEFAULT 1,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PriceFloorCalc_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CostRateCard_effectiveFrom_key" ON "CostRateCard"("effectiveFrom");

-- CreateIndex
CREATE UNIQUE INDEX "FxRate_quote_source_sourceUpdatedAt_key" ON "FxRate"("quote", "source", "sourceUpdatedAt");

-- CreateIndex
CREATE INDEX "PriceFloorCalc_enquiryId_createdAt_idx" ON "PriceFloorCalc"("enquiryId", "createdAt");

-- AddForeignKey
ALTER TABLE "PriceFloorCalc" ADD CONSTRAINT "PriceFloorCalc_enquiryId_fkey" FOREIGN KEY ("enquiryId") REFERENCES "Enquiry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceFloorCalc" ADD CONSTRAINT "PriceFloorCalc_rateCardId_fkey" FOREIGN KEY ("rateCardId") REFERENCES "CostRateCard"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceFloorCalc" ADD CONSTRAINT "PriceFloorCalc_fxRateId_fkey" FOREIGN KEY ("fxRateId") REFERENCES "FxRate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
