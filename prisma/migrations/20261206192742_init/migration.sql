-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'MERCHANDISER', 'INDUSTRIAL_ENGINEER', 'PRODUCTION_PLANNER', 'COMMERCIAL_MANAGER');

-- CreateEnum
CREATE TYPE "EnquiryStatus" AS ENUM ('DRAFT', 'OPEN', 'QUOTED', 'CONFIRMED', 'LOST');

-- CreateEnum
CREATE TYPE "OperationCategory" AS ENUM ('CUTTING', 'SEWING', 'FINISHING');

-- CreateEnum
CREATE TYPE "ConsumptionBasisUnit" AS ENUM ('PER_PIECE', 'PER_DOZEN');

-- CreateEnum
CREATE TYPE "ExceptionType" AS ENUM ('HOLIDAY', 'EID_SHUTDOWN', 'COMPENSATING_DAY', 'OVERTIME', 'MAINTENANCE');

-- CreateEnum
CREATE TYPE "AllocationStatus" AS ENUM ('HELD', 'COMMITTED', 'RELEASED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT NOT NULL,
    "actorRole" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "reason" TEXT,
    "before" JSONB,
    "after" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FactorySettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "weeklyOffDays" INTEGER[],
    "bookingDays" INTEGER NOT NULL DEFAULT 2,
    "packingDays" INTEGER NOT NULL DEFAULT 2,
    "finishingDays" INTEGER NOT NULL DEFAULT 3,
    "cuttingDays" INTEGER NOT NULL DEFAULT 2,
    "fabricBufferDays" INTEGER NOT NULL DEFAULT 3,
    "holdValidityDays" INTEGER NOT NULL DEFAULT 7,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FactorySettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Style" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT,
    "imageUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Style_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Enquiry" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "buyerName" TEXT NOT NULL,
    "styleId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "targetPricePerPc" DECIMAL(10,4) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "shipmentDate" DATE NOT NULL,
    "status" "EnquiryStatus" NOT NULL DEFAULT 'OPEN',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Enquiry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EnquiryBreakdown" (
    "id" TEXT NOT NULL,
    "enquiryId" TEXT NOT NULL,
    "colour" TEXT NOT NULL,
    "size" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "EnquiryBreakdown_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Operation" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "OperationCategory" NOT NULL,
    "machineType" TEXT NOT NULL,
    "garmentCategory" TEXT NOT NULL,
    "description" TEXT,
    "imageUrl" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Operation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OperationSmvVersion" (
    "id" TEXT NOT NULL,
    "operationId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "smv" DECIMAL(8,4) NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "effectiveTo" DATE,
    "note" TEXT,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OperationSmvVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Bulletin" (
    "id" TEXT NOT NULL,
    "enquiryId" TEXT NOT NULL,
    "totalSmv" DECIMAL(10,4) NOT NULL,
    "totalMinutes" DECIMAL(14,2) NOT NULL,
    "updatedById" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Bulletin_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BulletinOperation" (
    "id" TEXT NOT NULL,
    "bulletinId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "operationId" TEXT,
    "smvVersionId" TEXT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "machineType" TEXT NOT NULL,
    "category" "OperationCategory" NOT NULL,
    "smv" DECIMAL(8,4) NOT NULL,
    "isCustom" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "BulletinOperation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsumptionBasis" (
    "id" TEXT NOT NULL,
    "enquiryId" TEXT NOT NULL,
    "fabricName" TEXT NOT NULL,
    "fabricUnit" "ConsumptionBasisUnit" NOT NULL DEFAULT 'PER_PIECE',
    "fabricConsumption" DECIMAL(10,4) NOT NULL,
    "wastagePct" DECIMAL(5,2) NOT NULL,
    "supplierLeadDays" INTEGER NOT NULL,
    "fabricPerPiece" DECIMAL(10,4) NOT NULL,
    "totalFabricRequired" DECIMAL(14,2) NOT NULL,
    "latestFabricInhouse" DATE NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConsumptionBasis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TrimItem" (
    "id" TEXT NOT NULL,
    "basisId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "perPiece" DECIMAL(10,4) NOT NULL,
    "totalRequired" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "TrimItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductionLine" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "operatorCount" INTEGER NOT NULL,
    "hoursPerDay" DECIMAL(4,2) NOT NULL,
    "categories" TEXT[],
    "floorNote" TEXT,
    "imageUrl" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductionLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EfficiencyRevision" (
    "id" TEXT NOT NULL,
    "lineId" TEXT NOT NULL,
    "efficiencyPct" DECIMAL(5,2) NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "reason" TEXT,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EfficiencyRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CalendarException" (
    "id" TEXT NOT NULL,
    "type" "ExceptionType" NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "lineId" TEXT,
    "extraHours" DECIMAL(4,2),
    "reason" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    "revokedBy" TEXT,

    CONSTRAINT "CalendarException_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CapacityAllocation" (
    "id" TEXT NOT NULL,
    "enquiryId" TEXT NOT NULL,
    "lineId" TEXT NOT NULL,
    "weekStart" DATE NOT NULL,
    "minutes" INTEGER NOT NULL,
    "status" "AllocationStatus" NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CapacityAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeasibilityRun" (
    "id" TEXT NOT NULL,
    "enquiryId" TEXT NOT NULL,
    "runOn" DATE NOT NULL,
    "shipmentDate" DATE NOT NULL,
    "feasible" BOOLEAN NOT NULL,
    "constraint" TEXT NOT NULL,
    "latestStartDate" DATE,
    "requiredMinutes" INTEGER NOT NULL,
    "availableMinutes" INTEGER NOT NULL,
    "detail" JSONB NOT NULL,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeasibilityRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "AuditLog_entity_entityId_idx" ON "AuditLog"("entity", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Style_code_key" ON "Style"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Enquiry_reference_key" ON "Enquiry"("reference");

-- CreateIndex
CREATE INDEX "Enquiry_status_idx" ON "Enquiry"("status");

-- CreateIndex
CREATE INDEX "Enquiry_shipmentDate_idx" ON "Enquiry"("shipmentDate");

-- CreateIndex
CREATE UNIQUE INDEX "EnquiryBreakdown_enquiryId_colour_size_key" ON "EnquiryBreakdown"("enquiryId", "colour", "size");

-- CreateIndex
CREATE UNIQUE INDEX "Operation_code_key" ON "Operation"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Operation_name_key" ON "Operation"("name");

-- CreateIndex
CREATE UNIQUE INDEX "OperationSmvVersion_operationId_version_key" ON "OperationSmvVersion"("operationId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "OperationSmvVersion_operationId_effectiveFrom_key" ON "OperationSmvVersion"("operationId", "effectiveFrom");

-- CreateIndex
CREATE UNIQUE INDEX "Bulletin_enquiryId_key" ON "Bulletin"("enquiryId");

-- CreateIndex
CREATE UNIQUE INDEX "BulletinOperation_bulletinId_sequence_key" ON "BulletinOperation"("bulletinId", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "ConsumptionBasis_enquiryId_key" ON "ConsumptionBasis"("enquiryId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductionLine_code_key" ON "ProductionLine"("code");

-- CreateIndex
CREATE UNIQUE INDEX "EfficiencyRevision_lineId_effectiveFrom_key" ON "EfficiencyRevision"("lineId", "effectiveFrom");

-- CreateIndex
CREATE INDEX "CalendarException_startDate_endDate_idx" ON "CalendarException"("startDate", "endDate");

-- CreateIndex
CREATE INDEX "CapacityAllocation_lineId_weekStart_idx" ON "CapacityAllocation"("lineId", "weekStart");

-- CreateIndex
CREATE UNIQUE INDEX "CapacityAllocation_enquiryId_lineId_weekStart_key" ON "CapacityAllocation"("enquiryId", "lineId", "weekStart");

-- CreateIndex
CREATE INDEX "FeasibilityRun_enquiryId_createdAt_idx" ON "FeasibilityRun"("enquiryId", "createdAt");

-- AddForeignKey
ALTER TABLE "Enquiry" ADD CONSTRAINT "Enquiry_styleId_fkey" FOREIGN KEY ("styleId") REFERENCES "Style"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Enquiry" ADD CONSTRAINT "Enquiry_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnquiryBreakdown" ADD CONSTRAINT "EnquiryBreakdown_enquiryId_fkey" FOREIGN KEY ("enquiryId") REFERENCES "Enquiry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperationSmvVersion" ADD CONSTRAINT "OperationSmvVersion_operationId_fkey" FOREIGN KEY ("operationId") REFERENCES "Operation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bulletin" ADD CONSTRAINT "Bulletin_enquiryId_fkey" FOREIGN KEY ("enquiryId") REFERENCES "Enquiry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BulletinOperation" ADD CONSTRAINT "BulletinOperation_bulletinId_fkey" FOREIGN KEY ("bulletinId") REFERENCES "Bulletin"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BulletinOperation" ADD CONSTRAINT "BulletinOperation_operationId_fkey" FOREIGN KEY ("operationId") REFERENCES "Operation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BulletinOperation" ADD CONSTRAINT "BulletinOperation_smvVersionId_fkey" FOREIGN KEY ("smvVersionId") REFERENCES "OperationSmvVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsumptionBasis" ADD CONSTRAINT "ConsumptionBasis_enquiryId_fkey" FOREIGN KEY ("enquiryId") REFERENCES "Enquiry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TrimItem" ADD CONSTRAINT "TrimItem_basisId_fkey" FOREIGN KEY ("basisId") REFERENCES "ConsumptionBasis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EfficiencyRevision" ADD CONSTRAINT "EfficiencyRevision_lineId_fkey" FOREIGN KEY ("lineId") REFERENCES "ProductionLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CalendarException" ADD CONSTRAINT "CalendarException_lineId_fkey" FOREIGN KEY ("lineId") REFERENCES "ProductionLine"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CapacityAllocation" ADD CONSTRAINT "CapacityAllocation_enquiryId_fkey" FOREIGN KEY ("enquiryId") REFERENCES "Enquiry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CapacityAllocation" ADD CONSTRAINT "CapacityAllocation_lineId_fkey" FOREIGN KEY ("lineId") REFERENCES "ProductionLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeasibilityRun" ADD CONSTRAINT "FeasibilityRun_enquiryId_fkey" FOREIGN KEY ("enquiryId") REFERENCES "Enquiry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
