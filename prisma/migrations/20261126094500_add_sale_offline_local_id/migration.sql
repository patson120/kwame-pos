-- AlterTable
ALTER TABLE "Sale" ADD COLUMN     "offlineLocalId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Sale_offlineLocalId_key" ON "Sale"("offlineLocalId");
