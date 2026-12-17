-- CreateTable
CREATE TABLE IF NOT EXISTS "PublicCheckout" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "total" DOUBLE PRECISION NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "result" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PublicCheckout_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "PublicCheckoutSlot" (
    "id" TEXT NOT NULL,
    "checkoutId" TEXT NOT NULL,
    "courtId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,

    CONSTRAINT "PublicCheckoutSlot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "PublicCheckout_tenantId_status_idx" ON "PublicCheckout"("tenantId", "status");
CREATE INDEX IF NOT EXISTS "PublicCheckout_createdAt_idx" ON "PublicCheckout"("createdAt");
CREATE INDEX IF NOT EXISTS "PublicCheckoutSlot_courtId_date_idx" ON "PublicCheckoutSlot"("courtId", "date");

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "PublicCheckoutSlot" ADD CONSTRAINT "PublicCheckoutSlot_checkoutId_fkey" FOREIGN KEY ("checkoutId") REFERENCES "PublicCheckout"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
