-- CreateTable
CREATE TABLE IF NOT EXISTS "TenantPixConfig" (
    "tenantId" TEXT NOT NULL,
    "keyType" TEXT NOT NULL,
    "pixKey" TEXT NOT NULL,
    "receiverName" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "depositPercent" INTEGER NOT NULL DEFAULT 100,
    "allowPayAtVenue" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantPixConfig_pkey" PRIMARY KEY ("tenantId")
);
