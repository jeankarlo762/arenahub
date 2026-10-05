-- Aditiva e idempotente (reaplicável): nada é removido. Leads antigos ficam com websiteStatus NULL (= UNKNOWN) até a próxima (re)classificação.
ALTER TABLE "Prospect" ADD COLUMN IF NOT EXISTS "confirmedWebsite" TEXT,
ADD COLUMN IF NOT EXISTS "websiteStatus" TEXT,
ADD COLUMN IF NOT EXISTS "websiteConfidence" DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS "websiteEvidence" JSONB,
ADD COLUMN IF NOT EXISTS "websiteDecidedAt" TIMESTAMP(3);

ALTER TABLE "Nicho" ADD COLUMN IF NOT EXISTS "termosBusca" TEXT[] DEFAULT ARRAY[]::TEXT[];

CREATE TABLE IF NOT EXISTS "ApiUsage" (
    "key" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ApiUsage_pkey" PRIMARY KEY ("key")
);
CREATE INDEX IF NOT EXISTS "ApiUsage_provider_idx" ON "ApiUsage"("provider");
