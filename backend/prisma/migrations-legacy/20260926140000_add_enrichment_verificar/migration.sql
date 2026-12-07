-- Sugestões do enriquecimento (nome bateu, cidade não): precisam de confirmação na UI.
ALTER TABLE "Prospect" ADD COLUMN "instagramVerificar" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Prospect" ADD COLUMN "foundWebsiteVerificar" BOOLEAN NOT NULL DEFAULT false;
