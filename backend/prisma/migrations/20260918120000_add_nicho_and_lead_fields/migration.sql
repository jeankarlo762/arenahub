-- CreateTable
CREATE TABLE "Nicho" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Nicho_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "Prospect" ADD COLUMN     "avaliacao" DOUBLE PRECISION,
ADD COLUMN     "destinoReal" TEXT,
ADD COLUMN     "nichoId" TEXT,
ADD COLUMN     "numAvaliacoes" INTEGER,
ADD COLUMN     "placeId" TEXT,
ADD COLUMN     "statusSite" TEXT NOT NULL DEFAULT 'sem_nada',
ALTER COLUMN "whatsapp" DROP NOT NULL,
ALTER COLUMN "status" SET DEFAULT 'nao_contatado';

-- CreateIndex
CREATE UNIQUE INDEX "Nicho_nome_key" ON "Nicho"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "Prospect_placeId_key" ON "Prospect"("placeId");

-- CreateIndex
CREATE INDEX "Prospect_nichoId_statusSite_idx" ON "Prospect"("nichoId", "statusSite");

-- AddForeignKey
ALTER TABLE "Prospect" ADD CONSTRAINT "Prospect_nichoId_fkey" FOREIGN KEY ("nichoId") REFERENCES "Nicho"("id") ON DELETE CASCADE ON UPDATE CASCADE;
