-- CreateEnum
CREATE TYPE "CustomRequestStatus" AS ENUM ('NEW', 'CONTACTED', 'ACCEPTED', 'DECLINED', 'COMPLETED');

-- CreateTable
CREATE TABLE "CustomRequest" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reference" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "status" "CustomRequestStatus" NOT NULL DEFAULT 'NEW',
    "customerName" TEXT NOT NULL,
    "customerPhone" TEXT NOT NULL,
    "customerEmail" TEXT,
    "itemIdea" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "coloursSize" TEXT,
    "neededBy" DATE,
    "budget" INTEGER,
    "notes" TEXT,
    "ownerNotifiedAt" TIMESTAMP(3),

    CONSTRAINT "CustomRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CustomRequest_reference_key" ON "CustomRequest"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "CustomRequest_idempotencyKey_key" ON "CustomRequest"("idempotencyKey");

-- CreateIndex
CREATE INDEX "CustomRequest_status_createdAt_idx" ON "CustomRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "CustomRequest_customerPhone_createdAt_idx" ON "CustomRequest"("customerPhone", "createdAt");
