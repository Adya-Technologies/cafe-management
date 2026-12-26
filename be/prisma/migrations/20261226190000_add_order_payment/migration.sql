-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE 'ESEWA';
ALTER TYPE "PaymentMethod" ADD VALUE 'KHALTI';

-- AlterTable: the cafe's own merchant QR, used to make a QR for each bill
ALTER TABLE "Branch" ADD COLUMN "paymentQr" TEXT;

-- AlterTable: being served and being paid are separate
ALTER TABLE "Order" ADD COLUMN "paidAt" TIMESTAMP(3),
ADD COLUMN "paidBy" TEXT;

-- Until now a completed order counted as paid, so past orders keep that meaning
UPDATE "Order" SET "paidAt" = COALESCE("completedAt", "updatedAt") WHERE "status" = 'COMPLETED';

-- CreateIndex
CREATE INDEX "Order_paidAt_idx" ON "Order"("paidAt");
