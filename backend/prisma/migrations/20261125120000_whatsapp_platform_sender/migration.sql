-- AlterTable: número único da plataforma para notificações de WhatsApp
ALTER TABLE "WhatsAppCloudConfig" ADD COLUMN IF NOT EXISTS "wabaId" TEXT;
ALTER TABLE "WhatsAppCloudConfig" ADD COLUMN IF NOT EXISTS "phoneNumberId" TEXT;
ALTER TABLE "WhatsAppCloudConfig" ADD COLUMN IF NOT EXISTS "accessTokenEnc" TEXT;
ALTER TABLE "WhatsAppCloudConfig" ADD COLUMN IF NOT EXISTS "displayPhone" TEXT;
ALTER TABLE "WhatsAppCloudConfig" ADD COLUMN IF NOT EXISTS "fallbackTemplateName" TEXT;
ALTER TABLE "WhatsAppCloudConfig" ADD COLUMN IF NOT EXISTS "fallbackTemplateLang" TEXT;
