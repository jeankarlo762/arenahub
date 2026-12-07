ALTER TABLE "Prospect" ADD COLUMN "phoneE164" TEXT;
ALTER TABLE "Prospect" ADD COLUMN "phoneCountry" TEXT;
ALTER TABLE "Prospect" ADD COLUMN "phoneMobile" BOOLEAN;
-- Leads existentes são preenchidos em segundo plano pela fila (botão "Enriquecer").
