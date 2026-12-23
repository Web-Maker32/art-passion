-- Customise options on products. Additive only: existing products keep
-- customising off, existing carts are untouched, and existing order lines get
-- NULL, so they display exactly as before.

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "customisation" JSONB;

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "customisable" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "customisation" JSONB;

-- CreateTable
CREATE TABLE "CustomisedCartItem" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cartId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "choicesKey" TEXT NOT NULL,
    "choices" JSONB NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" INTEGER NOT NULL,

    CONSTRAINT "CustomisedCartItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CustomisedCartItem_variantId_idx" ON "CustomisedCartItem"("variantId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomisedCartItem_cartId_variantId_choicesKey_key" ON "CustomisedCartItem"("cartId", "variantId", "choicesKey");

-- AddForeignKey
ALTER TABLE "CustomisedCartItem" ADD CONSTRAINT "CustomisedCartItem_cartId_fkey" FOREIGN KEY ("cartId") REFERENCES "Cart"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomisedCartItem" ADD CONSTRAINT "CustomisedCartItem_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "Variant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
