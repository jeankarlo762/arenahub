-- Pix do link público com confirmação automática pelo Asaas (conta do dono da arena).

-- TenantPixConfig: modo (STATIC | ASAAS) e credenciais do Asaas; campos da chave passam a ter default.
ALTER TABLE "TenantPixConfig" ADD COLUMN IF NOT EXISTS "mode" TEXT NOT NULL DEFAULT 'STATIC';
ALTER TABLE "TenantPixConfig" ALTER COLUMN "keyType" SET DEFAULT '';
ALTER TABLE "TenantPixConfig" ALTER COLUMN "pixKey" SET DEFAULT '';
ALTER TABLE "TenantPixConfig" ALTER COLUMN "receiverName" SET DEFAULT '';
ALTER TABLE "TenantPixConfig" ALTER COLUMN "city" SET DEFAULT '';
ALTER TABLE "TenantPixConfig" ADD COLUMN IF NOT EXISTS "asaasApiKeyEnc" TEXT;
ALTER TABLE "TenantPixConfig" ADD COLUMN IF NOT EXISTS "asaasSandbox" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "TenantPixConfig" ADD COLUMN IF NOT EXISTS "asaasAddressKey" TEXT;
ALTER TABLE "TenantPixConfig" ADD COLUMN IF NOT EXISTS "asaasAccountName" TEXT;
ALTER TABLE "TenantPixConfig" ADD COLUMN IF NOT EXISTS "asaasWebhookId" TEXT;
ALTER TABLE "TenantPixConfig" ADD COLUMN IF NOT EXISTS "asaasWebhookTokenEnc" TEXT;

-- PublicCheckout: modo, valor cobrado, QR Codes do Asaas e a cobrança que pagou.
ALTER TABLE "PublicCheckout" ADD COLUMN IF NOT EXISTS "provider" TEXT NOT NULL DEFAULT 'STATIC';
ALTER TABLE "PublicCheckout" ADD COLUMN IF NOT EXISTS "amount" DOUBLE PRECISION;
ALTER TABLE "PublicCheckout" ADD COLUMN IF NOT EXISTS "pixQrCodeIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "PublicCheckout" ADD COLUMN IF NOT EXISTS "paymentId" TEXT;
ALTER TABLE "PublicCheckout" ADD COLUMN IF NOT EXISTS "paidAt" TIMESTAMP(3);
