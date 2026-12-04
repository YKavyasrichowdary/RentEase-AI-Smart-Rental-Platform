-- AlterTable
ALTER TABLE "Property" ADD COLUMN     "floor" INTEGER,
ADD COLUMN     "parking" TEXT,
ADD COLUMN     "propertyAge" INTEGER;

-- AlterTable
ALTER TABLE "PropertyAssessment" ALTER COLUMN "estimatedRentLow" DROP NOT NULL,
ALTER COLUMN "estimatedRentMid" DROP NOT NULL,
ALTER COLUMN "estimatedRentHigh" DROP NOT NULL;
