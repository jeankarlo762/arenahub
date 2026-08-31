/**
 * Módulo de Unidades — backfill único. Cria uma "Unidade Principal" para cada
 * tenant que ainda não tem nenhuma unidade, e aponta todos os registros já
 * existentes desse tenant (quadras, agendamentos, mensalistas, bar, etc.)
 * para ela. Idempotente: tenants que já têm ao menos uma unidade são
 * ignorados por completo.
 *
 * Não roda automaticamente (o deploy usa `prisma db push`, sem hook de
 * migração) — rodar manualmente uma vez por ambiente:
 *   npx tsx prisma/backfill-units.ts
 */
import 'dotenv/config'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

// Models com `unitId` — mesmo conjunto do UNIT_MODELS em src/config/database.ts.
const UNIT_SCOPED_DELEGATES = [
  'court', 'courtSlotPrice', 'schedule', 'courtPhoto', 'timePeriod',
  'booking', 'barProduct', 'barCategory', 'barOrder', 'barOrderItem',
  'barTransaction', 'rental', 'rentalPayment', 'player', 'tournament', 'tournamentTeam',
] as const

async function main() {
  const tenants = await prisma.tenant.findMany({ select: { id: true, name: true } })
  let migrated = 0

  for (const tenant of tenants) {
    const existing = await prisma.unit.findFirst({ where: { tenantId: tenant.id }, select: { id: true } })
    if (existing) continue

    const unit = await prisma.unit.create({
      data: { tenantId: tenant.id, name: 'Unidade Principal' },
    })

    for (const delegate of UNIT_SCOPED_DELEGATES) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (prisma as any)[delegate].updateMany({
        where: { tenantId: tenant.id, unitId: null },
        data: { unitId: unit.id },
      })
    }

    migrated++
    console.log(`✅ ${tenant.name} — Unidade Principal criada (${unit.id})`)
  }

  console.log(`\nConcluído: ${migrated} tenant(s) migrado(s), ${tenants.length - migrated} já tinham unidade.`)
}

main()
  .catch((e) => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())
