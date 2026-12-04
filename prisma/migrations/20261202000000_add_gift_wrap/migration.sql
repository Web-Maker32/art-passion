-- Gift wrapping per order. Additive only: existing orders get giftWrap = false
-- and giftWrapFee = 0, so they display exactly as before. The gift message
-- reuses the existing "giftNote" column.

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "giftWrap" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "giftWrapFee" INTEGER NOT NULL DEFAULT 0;
