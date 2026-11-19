-- AlterTable
ALTER TABLE "Sale" ALTER COLUMN "paymentMethod" DROP NOT NULL;

-- AlterTable
ALTER TABLE "SaleItem" ADD COLUMN     "note" TEXT;
