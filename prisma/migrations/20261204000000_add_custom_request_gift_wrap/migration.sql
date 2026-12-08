-- Gift wrapping on custom requests. Additive only: existing requests get
-- giftWrap = false and no gift message, so they display exactly as before.
-- The fee is added to the quote, so no amount column is needed.

-- AlterTable
ALTER TABLE "CustomRequest" ADD COLUMN     "giftWrap" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "giftNote" TEXT;
