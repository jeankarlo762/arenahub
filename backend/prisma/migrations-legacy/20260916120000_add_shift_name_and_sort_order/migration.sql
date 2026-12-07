-- AlterTable
ALTER TABLE "Shift" ADD COLUMN     "name" TEXT NOT NULL DEFAULT 'Turno',
ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0;

-- Backfill: nome e ordem legíveis pros turnos MANHA/TARDE/NOITE que já
-- existiam antes de turnos virarem editáveis/criáveis livremente.
UPDATE "Shift" SET "name" = 'Manhã', "sortOrder" = 0 WHERE "key" = 'MANHA';
UPDATE "Shift" SET "name" = 'Tarde', "sortOrder" = 1 WHERE "key" = 'TARDE';
UPDATE "Shift" SET "name" = 'Noite', "sortOrder" = 2 WHERE "key" = 'NOITE';
