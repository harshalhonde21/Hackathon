-- CreateEnum
CREATE TYPE "BusinessType" AS ENUM ('FACTORY', 'DEALER', 'REPAIR_SHOP');

-- CreateEnum
CREATE TYPE "PartCategory" AS ENUM ('BEARING', 'V_BELT', 'PROX_SENSOR', 'SOLENOID_VALVE', 'OIL_SEAL', 'CONTACTOR', 'OTHER');

-- CreateEnum
CREATE TYPE "StockCondition" AS ENUM ('NEW', 'USED', 'REFURBISHED');

-- CreateEnum
CREATE TYPE "Urgency" AS ENUM ('CRITICAL', 'HIGH', 'NORMAL');

-- CreateEnum
CREATE TYPE "RequestStatus" AS ENUM ('OPEN', 'FULFILLED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ResponseStatus" AS ENUM ('OFFERED', 'ACCEPTED', 'DECLINED');

-- CreateTable
CREATE TABLE "Business" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "BusinessType" NOT NULL,
    "area" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "phone" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "responseRate" DOUBLE PRECISION NOT NULL DEFAULT 0.8,
    "avgResponseMins" INTEGER NOT NULL DEFAULT 30,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Business_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Part" (
    "id" TEXT NOT NULL,
    "category" "PartCategory" NOT NULL,
    "brand" TEXT NOT NULL,
    "partNumber" TEXT NOT NULL,
    "partNumberNorm" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "equivKey" TEXT NOT NULL,
    "familyKey" TEXT NOT NULL,
    "specs" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Part_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Inventory" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "partId" TEXT NOT NULL,
    "qty" INTEGER NOT NULL,
    "condition" "StockCondition" NOT NULL DEFAULT 'NEW',
    "price" DOUBLE PRECISION,
    "isSurplus" BOOLEAN NOT NULL DEFAULT false,
    "binLocation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Inventory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Request" (
    "id" TEXT NOT NULL,
    "requesterId" TEXT NOT NULL,
    "rawQuery" TEXT NOT NULL,
    "parsed" JSONB NOT NULL,
    "partLabel" TEXT NOT NULL,
    "category" "PartCategory" NOT NULL,
    "equivKey" TEXT,
    "familyKey" TEXT,
    "qtyNeeded" INTEGER NOT NULL DEFAULT 1,
    "urgency" "Urgency" NOT NULL DEFAULT 'HIGH',
    "radiusKm" DOUBLE PRECISION NOT NULL DEFAULT 25,
    "downtimeCostPerHour" INTEGER NOT NULL DEFAULT 25000,
    "note" TEXT,
    "status" "RequestStatus" NOT NULL DEFAULT 'OPEN',
    "acceptedResponseId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fulfilledAt" TIMESTAMP(3),

    CONSTRAINT "Request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RequestTarget" (
    "requestId" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "hasListedStock" BOOLEAN NOT NULL DEFAULT false,
    "distanceKm" DOUBLE PRECISION NOT NULL,
    "seenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RequestTarget_pkey" PRIMARY KEY ("requestId","businessId")
);

-- CreateTable
CREATE TABLE "Response" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "qty" INTEGER NOT NULL,
    "price" DOUBLE PRECISION,
    "etaMinutes" INTEGER NOT NULL,
    "condition" "StockCondition" NOT NULL DEFAULT 'NEW',
    "partOffered" TEXT,
    "note" TEXT,
    "status" "ResponseStatus" NOT NULL DEFAULT 'OFFERED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Response_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Part_equivKey_idx" ON "Part"("equivKey");

-- CreateIndex
CREATE INDEX "Part_familyKey_idx" ON "Part"("familyKey");

-- CreateIndex
CREATE UNIQUE INDEX "Part_brand_partNumberNorm_key" ON "Part"("brand", "partNumberNorm");

-- CreateIndex
CREATE INDEX "Inventory_partId_idx" ON "Inventory"("partId");

-- CreateIndex
CREATE UNIQUE INDEX "Inventory_businessId_partId_condition_key" ON "Inventory"("businessId", "partId", "condition");

-- CreateIndex
CREATE INDEX "Request_status_idx" ON "Request"("status");

-- CreateIndex
CREATE INDEX "RequestTarget_businessId_idx" ON "RequestTarget"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "Response_requestId_supplierId_key" ON "Response"("requestId", "supplierId");

-- AddForeignKey
ALTER TABLE "Inventory" ADD CONSTRAINT "Inventory_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inventory" ADD CONSTRAINT "Inventory_partId_fkey" FOREIGN KEY ("partId") REFERENCES "Part"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Request" ADD CONSTRAINT "Request_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequestTarget" ADD CONSTRAINT "RequestTarget_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "Request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequestTarget" ADD CONSTRAINT "RequestTarget_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Response" ADD CONSTRAINT "Response_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "Request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Response" ADD CONSTRAINT "Response_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;
