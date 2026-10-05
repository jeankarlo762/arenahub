-- Aditiva e idempotente (pode ser reaplicada). Leads existentes ficam com websiteOutcome NULL = SEM comprovação vigente:
-- não entram em campanha "só sem site" até serem reinvestigados (a decisão antiga continua visível como histórico).
ALTER TABLE "Prospect"
  ADD COLUMN IF NOT EXISTS "websiteOutcome" TEXT,
  ADD COLUMN IF NOT EXISTS "websiteValidUntil" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "investigationLockToken" TEXT;
ALTER TABLE "ApiCache" ADD COLUMN IF NOT EXISTS "claimToken" TEXT;
ALTER TABLE "CampaignRecipient" ADD COLUMN IF NOT EXISTS "skipReason" TEXT;
