-- Aditiva e idempotente (reaplicável): nada é removido nem reescrito. Leads existentes ficam com investigationState NULL (legado) até serem enfileirados.
ALTER TABLE "Prospect"
  ADD COLUMN IF NOT EXISTS "websiteReason" TEXT,
  ADD COLUMN IF NOT EXISTS "websiteCoverage" JSONB,
  ADD COLUMN IF NOT EXISTS "websiteConfirmation" JSONB,
  ADD COLUMN IF NOT EXISTS "classifierVersion" TEXT,
  ADD COLUMN IF NOT EXISTS "investigationState" TEXT,
  ADD COLUMN IF NOT EXISTS "investigationNextAction" TEXT,
  ADD COLUMN IF NOT EXISTS "investigationAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "investigationNextRunAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "investigationWaitReason" TEXT,
  ADD COLUMN IF NOT EXISTS "investigationLastError" TEXT,
  ADD COLUMN IF NOT EXISTS "investigationLockedBy" TEXT,
  ADD COLUMN IF NOT EXISTS "investigationLockedUntil" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "investigationForceAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "investigationPriority" DOUBLE PRECISION NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS "Prospect_investigationState_investigationNextRunAt_idx" ON "Prospect"("investigationState", "investigationNextRunAt");
CREATE INDEX IF NOT EXISTS "Prospect_nichoId_websiteStatus_idx" ON "Prospect"("nichoId", "websiteStatus");

-- confirmedWebsite passa a ser HISTÓRICO (última URL já confirmada); a validade atual fica em websiteConfirmation.
CREATE TABLE IF NOT EXISTS "LeadEvidence" (
    "id" TEXT NOT NULL,
    "prospectId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "outcome" TEXT,
    "fromCache" BOOLEAN NOT NULL DEFAULT false,
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dependsOn" TEXT NOT NULL DEFAULT '',
    "version" TEXT NOT NULL DEFAULT '',
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LeadEvidence_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "LeadEvidence_prospectId_source_type_key_key" ON "LeadEvidence"("prospectId", "source", "type", "key");
CREATE INDEX IF NOT EXISTS "LeadEvidence_prospectId_idx" ON "LeadEvidence"("prospectId");
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LeadEvidence_prospectId_fkey') THEN
    ALTER TABLE "LeadEvidence" ADD CONSTRAINT "LeadEvidence_prospectId_fkey" FOREIGN KEY ("prospectId") REFERENCES "Prospect"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "ApiCache" (
    "key" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "outcome" TEXT,
    "response" JSONB,
    "collectedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "inFlightUntil" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ApiCache_pkey" PRIMARY KEY ("key")
);
CREATE INDEX IF NOT EXISTS "ApiCache_provider_expiresAt_idx" ON "ApiCache"("provider", "expiresAt");

CREATE TABLE IF NOT EXISTS "ProviderState" (
    "provider" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "reason" TEXT,
    "since" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ProviderState_pkey" PRIMARY KEY ("provider")
);
