-- Importação de projeto externo na Landing Page. Aditiva e idempotente.
ALTER TABLE "LandingPage" ADD COLUMN IF NOT EXISTS "customMode" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "LandingPage" ADD COLUMN IF NOT EXISTS "customFileName" TEXT;
ALTER TABLE "LandingPage" ADD COLUMN IF NOT EXISTS "customImportedAt" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "LandingPageFile" (
  "id" TEXT NOT NULL,
  "landingPageId" TEXT NOT NULL,
  "path" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "data" BYTEA NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LandingPageFile_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "LandingPageFile_landingPageId_path_key" ON "LandingPageFile"("landingPageId", "path");
DO $$ BEGIN
  ALTER TABLE "LandingPageFile" ADD CONSTRAINT "LandingPageFile_landingPageId_fkey"
    FOREIGN KEY ("landingPageId") REFERENCES "LandingPage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
