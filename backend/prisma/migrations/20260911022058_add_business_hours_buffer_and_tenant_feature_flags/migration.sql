-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN     "featureFlags" TEXT;

-- AlterTable
ALTER TABLE "BusinessHours" ADD COLUMN     "bufferMinutes" INTEGER NOT NULL DEFAULT 0;
