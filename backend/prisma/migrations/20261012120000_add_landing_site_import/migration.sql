-- AlterTable
ALTER TABLE "LandingPage" ADD COLUMN     "importedAt" TIMESTAMP(3),
ADD COLUMN     "importedEntry" TEXT,
ADD COLUMN     "importedName" TEXT,
ADD COLUMN     "mode" TEXT NOT NULL DEFAULT 'BUILDER';

-- CreateTable
CREATE TABLE "LandingSiteFile" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "landingPageId" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LandingSiteFile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LandingSiteFile_tenantId_idx" ON "LandingSiteFile"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "LandingSiteFile_landingPageId_path_key" ON "LandingSiteFile"("landingPageId", "path");

-- AddForeignKey
ALTER TABLE "LandingSiteFile" ADD CONSTRAINT "LandingSiteFile_landingPageId_fkey" FOREIGN KEY ("landingPageId") REFERENCES "LandingPage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

