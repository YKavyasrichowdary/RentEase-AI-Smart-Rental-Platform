/*
  Warnings:

  - Made the column `rentalUnitId` on table `RentalRequest` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "RentalRequest" ALTER COLUMN "rentalUnitId" SET NOT NULL;
