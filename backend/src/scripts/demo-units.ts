/**
 * Ambiente de teste: transforma a "Arena Demonstração" (demo@arenahub.com) em
 * uma conta com duas unidades — "Arena A" e "Arena B" — para demonstrar o
 * módulo de Unidades. Divide as quadras entre as duas e move junto tudo o que
 * pertence a cada quadra (agenda, mensalistas, faixas, torneios…). O que não
 * tem quadra (bar, despesas, lançamentos) fica na Arena A, e o cardápio do bar
 * é copiado para a Arena B.
 *
 * Idempotente: se a demo já tem 2 unidades ou mais, só distribui entre as duas primeiras o que
 * estiver sem unidade (caso de quem rodou o seed-demo de novo); sem nada solto, não faz nada.
 * Só mexe no tenant da demo. Rodar uma vez no ambiente de teste:
 *   node dist/scripts/demo-units.js
 */
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const tenant = await prisma.tenant.findFirst({
    where: { OR: [{ email: 'demo@arenahub.com' }, { bookingSlug: 'demo' }] },
    select: { id: true, name: true },
  })
  if (!tenant) {
    console.log('[demo-units] Tenant da demonstração não encontrado — nada a fazer.')
    return
  }
  const tenantId = tenant.id

  const existing = await prisma.unit.findMany({ where: { tenantId }, orderBy: { createdAt: 'asc' } })
  // Com 2 unidades ou mais, só distribui o que estiver sem unidade (ex.: depois de rodar o seed-demo de novo).
  const alreadySplit = existing.length >= 2
  if (alreadySplit) {
    const loose = await prisma.court.count({ where: { tenantId, unitId: null } })
    if (loose === 0) {
      console.log(`[demo-units] ${tenant.name} já tem ${existing.length} unidades e nenhuma quadra sem unidade — nada a fazer.`)
      return
    }
  }

  await prisma.$transaction(async (tx) => {
    const unitA = alreadySplit
      ? existing[0]
      : existing[0]
        ? await tx.unit.update({ where: { id: existing[0].id }, data: { name: 'Arena A', active: true } })
        : await tx.unit.create({ data: { tenantId, name: 'Arena A', address: 'Unidade Centro' } })
    const unitB = alreadySplit
      ? existing[1]
      : await tx.unit.create({ data: { tenantId, name: 'Arena B', address: 'Unidade Zona Sul' } })

    // Quadras: metade para cada unidade (ordem de cadastro).
    const courts = await tx.court.findMany({ where: { tenantId, unitId: null }, orderBy: { createdAt: 'asc' }, select: { id: true, name: true } })
    const half = Math.ceil(courts.length / 2)
    const unitOfCourt = new Map<string, string>()
    courts.forEach((c, i) => unitOfCourt.set(c.id, i < half ? unitA.id : unitB.id))

    for (const [courtId, unitId] of unitOfCourt) {
      await tx.court.update({ where: { id: courtId }, data: { unitId } })
      const byCourt = { where: { tenantId, courtId }, data: { unitId } }
      await tx.courtSlotPrice.updateMany(byCourt)
      await tx.schedule.updateMany(byCourt)
      await tx.timePeriod.updateMany(byCourt)
      await tx.courtPhoto.updateMany(byCourt)
      await tx.courtBand.updateMany(byCourt)
      await tx.booking.updateMany(byCourt)
      await tx.rental.updateMany(byCourt)
      await tx.tournament.updateMany(byCourt)
    }
    console.log(`[demo-units] Quadras: ${courts.map((c, i) => `${c.name} → ${i < half ? 'A' : 'B'}`).join(', ')}`)

    // O que sobrou sem unidade (sem quadra) vai para a Arena A.
    const toA = { where: { tenantId, unitId: null }, data: { unitId: unitA.id } }
    await tx.timePeriod.updateMany(toA)
    await tx.tournament.updateMany(toA)
    await tx.rental.updateMany(toA)
    await tx.booking.updateMany(toA)

    // Filhos acompanham o pai.
    for (const unit of [unitA, unitB]) {
      const bookings = await tx.booking.findMany({ where: { tenantId, unitId: unit.id }, select: { id: true } })
      await tx.bookingParticipant.updateMany({ where: { tenantId, bookingId: { in: bookings.map((b) => b.id) } }, data: { unitId: unit.id } })
      const rentals = await tx.rental.findMany({ where: { tenantId, unitId: unit.id }, select: { id: true } })
      await tx.rentalPayment.updateMany({ where: { tenantId, rentalId: { in: rentals.map((r) => r.id) } }, data: { unitId: unit.id } })
      const tournaments = await tx.tournament.findMany({ where: { tenantId, unitId: unit.id }, select: { id: true } })
      const tIds = tournaments.map((t) => t.id)
      await tx.tournamentTeam.updateMany({ where: { tenantId, tournamentId: { in: tIds } }, data: { unitId: unit.id } })
      await tx.tournamentCoupon.updateMany({ where: { tenantId, tournamentId: { in: tIds } }, data: { unitId: unit.id } })
    }

    // Comandas do rotativo acompanham a sessão; as demais vão para a Arena A.
    const participantOrders = await tx.bookingParticipant.findMany({
      where: { tenantId, orderId: { not: null } },
      select: { orderId: true, unitId: true },
    })
    for (const p of participantOrders) {
      if (p.orderId && p.unitId) await tx.barOrder.updateMany({ where: { id: p.orderId }, data: { unitId: p.unitId } })
    }
    await tx.barOrder.updateMany(toA)
    const orders = await tx.barOrder.findMany({ where: { tenantId }, select: { id: true, unitId: true } })
    for (const unit of [unitA, unitB]) {
      const ids = orders.filter((o) => o.unitId === unit.id).map((o) => o.id)
      await tx.barOrderItem.updateMany({ where: { tenantId, orderId: { in: ids } }, data: { unitId: unit.id } })
      await tx.barTransaction.updateMany({ where: { tenantId, orderId: { in: ids } }, data: { unitId: unit.id } })
    }

    // Bar: cardápio na Arena A e uma cópia na Arena B.
    const looseCategoryIds = (await tx.barCategory.findMany({ where: { tenantId, unitId: null }, select: { id: true } })).map((c) => c.id)
    const looseProductIds = (await tx.barProduct.findMany({ where: { tenantId, unitId: null }, select: { id: true } })).map((p) => p.id)
    await tx.barCategory.updateMany(toA)
    await tx.barProduct.updateMany(toA)
    await tx.barProductPhoto.updateMany(toA)
    const categories = await tx.barCategory.findMany({ where: { tenantId, id: { in: looseCategoryIds } } })
    const categoryMap = new Map<string, string>()
    for (const c of categories) {
      const copy = await tx.barCategory.create({ data: { tenantId, unitId: unitB.id, name: c.name } })
      categoryMap.set(c.id, copy.id)
    }
    const products = await tx.barProduct.findMany({ where: { tenantId, id: { in: looseProductIds } } })
    for (const p of products) {
      await tx.barProduct.create({
        data: {
          tenantId, unitId: unitB.id, name: p.name, description: p.description, price: p.price, costPrice: p.costPrice,
          category: p.category, categoryId: p.categoryId ? categoryMap.get(p.categoryId) ?? null : null,
          stockQuantity: p.stockQuantity, active: p.active,
        },
      })
    }

    // Demais registros sem quadra.
    await tx.player.updateMany(toA)
    await tx.fixedExpense.updateMany(toA)
    await tx.manualEntry.updateMany(toA)
    await tx.courtSlotPrice.updateMany(toA)
    await tx.schedule.updateMany(toA)
    await tx.courtPhoto.updateMany(toA)
    await tx.courtBand.updateMany(toA)

    console.log(`[demo-units] ${tenant.name}: unidades "Arena A" (${unitA.id}) e "Arena B" (${unitB.id}) prontas; cardápio copiado (${products.length} produtos).`)
  }, { timeout: 120_000 })
}

main()
  .catch((e) => { console.error('[demo-units] Falhou:', e); process.exit(1) })
  .finally(() => prisma.$disconnect())
