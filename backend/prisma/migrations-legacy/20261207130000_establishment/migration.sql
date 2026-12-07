-- Configurações → Estabelecimento: cores do painel, horário de abertura/fechamento e duração única.
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "brandPrimary" TEXT;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "brandSecondary" TEXT;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "brandTertiary" TEXT;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "openTime" TEXT;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "closeTime" TEXT;
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "bookingDuration" INTEGER;
