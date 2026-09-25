-- Novos campos do classificador de presença digital
ALTER TABLE "Prospect" ADD COLUMN "siteUrl" TEXT;
ALTER TABLE "Prospect" ADD COLUMN "linksEncontrados" JSONB;
ALTER TABLE "Prospect" ADD COLUMN "fonte" TEXT;
ALTER TABLE "Prospect" ADD COLUMN "verificadoEm" TIMESTAMP(3);

ALTER TABLE "Prospect" ALTER COLUMN "statusSite" SET DEFAULT 'sem_site';

-- Remapeamento de statusSite antigo -> nova taxonomia e cópia destinoReal -> siteUrl
-- rodam via `npx tsx prisma/migrate-site-status.ts` (deploy usa `prisma db push`,
-- que só sincroniza colunas — não roda UPDATEs de dado).
