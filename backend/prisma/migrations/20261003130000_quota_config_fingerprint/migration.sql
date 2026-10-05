-- Aditiva e idempotente. Sem linha para o provedor = nenhum ciclo registrado ainda (o contador anterior era FIXED/UTC).
CREATE TABLE IF NOT EXISTS "ApiQuotaConfig" (
    "provider" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "history" JSONB NOT NULL DEFAULT '[]',
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ApiQuotaConfig_pkey" PRIMARY KEY ("provider")
);
