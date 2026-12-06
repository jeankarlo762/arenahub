-- CreateTable
CREATE TABLE IF NOT EXISTS "TenantPixConfig" (
    "tenantId" TEXT NOT NULL,
    "keyType" TEXT NOT NULL,
    "pixKey" TEXT NOT NULL,
    "receiverName" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantPixConfig_pkey" PRIMARY KEY ("tenantId")
);
