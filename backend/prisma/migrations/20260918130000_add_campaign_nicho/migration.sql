-- AlterTable
ALTER TABLE "Campaign" ADD COLUMN     "nichoId" TEXT,
ADD COLUMN     "nichoNome" TEXT;

-- AddForeignKey
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_nichoId_fkey" FOREIGN KEY ("nichoId") REFERENCES "Nicho"("id") ON DELETE SET NULL ON UPDATE CASCADE;
