-- Campanhas existentes NÃO têm a intenção de público gravada (o "só sem site" nunca foi persistido): em vez de assumir "todos",
-- ficam como legacy_unverified e as em andamento são PAUSADAS. Nada é apagado; o envio só volta após revisão explícita
-- (POST /campaigns/:id/review-audience). Idempotente: depois da revisão o publico deixa de ser legacy_unverified e nada é refeito.
ALTER TABLE "Campaign" ADD COLUMN IF NOT EXISTS "publico" TEXT NOT NULL DEFAULT 'legacy_unverified';
UPDATE "Campaign" SET "status" = 'PAUSED' WHERE "publico" = 'legacy_unverified' AND "status" = 'RUNNING';
