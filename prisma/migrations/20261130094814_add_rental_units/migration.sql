
-- CreateEnum
CREATE TYPE "RentalMode" AS ENUM ('ENTIRE_PROPERTY', 'INDIVIDUAL_ROOMS');

-- CreateEnum
CREATE TYPE "RoomPricingMode" AS ENUM ('COMMON', 'INDIVIDUAL');

-- CreateEnum
CREATE TYPE "RentalUnitStatus" AS ENUM ('AVAILABLE', 'RENTED', 'UNAVAILABLE');

-- Add rental configuration to existing properties
ALTER TABLE "Property"
ADD COLUMN "rentalMode" "RentalMode" NOT NULL DEFAULT 'ENTIRE_PROPERTY',
ADD COLUMN "roomPricingMode" "RoomPricingMode" NOT NULL DEFAULT 'COMMON';

-- Add nullable rental unit reference to existing requests
ALTER TABLE "RentalRequest"
ADD COLUMN "rentalUnitId" TEXT;

-- Create RentalUnit table
CREATE TABLE "RentalUnit" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "rent" DECIMAL(12,2) NOT NULL,
    "status" "RentalUnitStatus" NOT NULL DEFAULT 'AVAILABLE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RentalUnit_pkey" PRIMARY KEY ("id")
);

-- BACKFILL: Create one rental unit for every existing property
-- Preserve the existing property rent and availability state.
INSERT INTO "RentalUnit" (
    "id",
    "propertyId",
    "name",
    "description",
    "rent",
    "status",
    "createdAt",
    "updatedAt"
)
SELECT
    gen_random_uuid()::text,
    p."id",
    'Entire Property',
    'Migrated from existing property listing',
    p."rent",
    CASE
        WHEN p."status" = 'RENTED'::"PropertyStatus"
            THEN 'RENTED'::"RentalUnitStatus"
        WHEN p."status" = 'UNAVAILABLE'::"PropertyStatus"
            THEN 'UNAVAILABLE'::"RentalUnitStatus"
        ELSE 'AVAILABLE'::"RentalUnitStatus"
    END,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "Property" p;

-- BACKFILL: Connect every historical rental request
-- to the rental unit belonging to its property.
UPDATE "RentalRequest" rr
SET "rentalUnitId" = ru."id"
FROM "RentalUnit" ru
WHERE rr."propertyId" = ru."propertyId";

-- Create indexes
CREATE INDEX "RentalUnit_propertyId_idx"
ON "RentalUnit"("propertyId");

CREATE INDEX "RentalUnit_propertyId_status_idx"
ON "RentalUnit"("propertyId", "status");

CREATE INDEX "RentalRequest_rentalUnitId_idx"
ON "RentalRequest"("rentalUnitId");

CREATE INDEX "RentalRequest_tenantId_rentalUnitId_idx"
ON "RentalRequest"("tenantId", "rentalUnitId");

CREATE INDEX "RentalRequest_tenantId_rentalUnitId_status_idx"
ON "RentalRequest"("tenantId", "rentalUnitId", "status");

-- Add foreign keys after backfilling
ALTER TABLE "RentalRequest"
ADD CONSTRAINT "RentalRequest_rentalUnitId_fkey"
FOREIGN KEY ("rentalUnitId")
REFERENCES "RentalUnit"("id")
ON DELETE RESTRICT
ON UPDATE CASCADE;

ALTER TABLE "RentalUnit"
ADD CONSTRAINT "RentalUnit_propertyId_fkey"
FOREIGN KEY ("propertyId")
REFERENCES "Property"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;
