-- Enriquecimento (Tavily), saúde do site e score de prioridade dos leads.
ALTER TABLE "Prospect" ADD COLUMN "siteStatus" TEXT;
ALTER TABLE "Prospect" ADD COLUMN "instagramHandle" TEXT;
ALTER TABLE "Prospect" ADD COLUMN "foundWebsite" TEXT;
ALTER TABLE "Prospect" ADD COLUMN "foundSiteStatus" TEXT;
ALTER TABLE "Prospect" ADD COLUMN "foundWebsiteSource" TEXT;
ALTER TABLE "Prospect" ADD COLUMN "enrichedAt" TIMESTAMP(3);
ALTER TABLE "Prospect" ADD COLUMN "leadScore" DOUBLE PRECISION NOT NULL DEFAULT 0;

CREATE INDEX "Prospect_nichoId_leadScore_idx" ON "Prospect"("nichoId", "leadScore");

-- Nova taxonomia de statusSite (leads existentes mantêm um valor válido).
UPDATE "Prospect" SET "statusSite" = 'so_ota' WHERE "statusSite" = 'so_plataforma';
UPDATE "Prospect" SET "statusSite" = 'fora_do_ar' WHERE "statusSite" = 'site_quebrado';
UPDATE "Prospect" SET "statusSite" = CASE
  WHEN "siteUrl" ILIKE '%instagram.com%' THEN 'so_instagram'
  WHEN "siteUrl" ILIKE '%facebook.com%' OR "siteUrl" ILIKE '%fb.com%' THEN 'so_facebook'
  ELSE 'link_bio' END
  WHERE "statusSite" = 'so_redes';
UPDATE "Prospect" SET "instagramHandle" = substring("instagram" from 'instagram\.com/([^/?#]+)')
  WHERE "instagram" IS NOT NULL AND "instagramHandle" IS NULL;

-- Backfill do leadScore com os mesmos pesos de lead-score.service.ts (rodar o
-- "Enriquecer" na UI recalcula com os dados de busca web).
UPDATE "Prospect" SET "leadScore" = ROUND((
  ln(COALESCE("numAvaliacoes", 0) + 1) * COALESCE("avaliacao", 0)
  + CASE WHEN "statusSite" = 'site_proprio' THEN -6
         ELSE 4 + CASE WHEN "instagram" IS NOT NULL THEN 3 ELSE 0 END END
  - CASE WHEN length(regexp_replace(COALESCE("whatsapp", ''), '\D', '', 'g')) < 8 THEN 1000 ELSE 0 END
)::numeric, 2);
