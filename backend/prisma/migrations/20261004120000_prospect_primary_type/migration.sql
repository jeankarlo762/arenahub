-- Aditiva e idempotente: tipo principal do lugar vindo do Text Search Pro.
ALTER TABLE "Prospect" ADD COLUMN IF NOT EXISTS "primaryType" TEXT;
