ALTER TABLE "Prospect" ADD COLUMN "ownerGroupId" TEXT;
CREATE INDEX "Prospect_ownerGroupId_idx" ON "Prospect"("ownerGroupId");
