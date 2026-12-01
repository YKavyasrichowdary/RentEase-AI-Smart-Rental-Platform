-- DropForeignKey
ALTER TABLE "RentalUnit" DROP CONSTRAINT "RentalUnit_propertyId_fkey";

-- AddForeignKey
ALTER TABLE "RentalUnit" ADD CONSTRAINT "RentalUnit_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
