import { prisma } from '../config/database'
import { getCourt } from './court.service'

// Preço individual por horário de início — sobrescreve court.pricePerSlot
// apenas para aquele horário específico, em qualquer dia da semana em que
// ele exista dentro do funcionamento do estabelecimento.

export async function listCourtSlotPrices(courtId: string) {
  await getCourt(courtId)
  return prisma.courtSlotPrice.findMany({ where: { courtId }, orderBy: { startTime: 'asc' } })
}

// Usado pela resolução de preço de slot (availability/booking) — formato de
// lookup rápido em vez de array.
export async function getCourtSlotPriceMap(courtId: string): Promise<Record<string, number>> {
  const rows = await prisma.courtSlotPrice.findMany({ where: { courtId } })
  const map: Record<string, number> = {}
  for (const row of rows) map[row.startTime] = Number(row.price)
  return map
}

const TIME_REGEX = /^\d{2}:\d{2}$/

export async function upsertCourtSlotPrice(courtId: string, startTime: string, price: number) {
  await getCourt(courtId)
  if (!TIME_REGEX.test(startTime)) {
    throw Object.assign(new Error('Horário inválido'), { statusCode: 400 })
  }
  if (!(price >= 0)) {
    throw Object.assign(new Error('Preço inválido'), { statusCode: 400 })
  }
  return prisma.courtSlotPrice.upsert({
    where: { courtId_startTime: { courtId, startTime } },
    update: { price },
    create: { courtId, startTime, price },
  })
}

export async function deleteCourtSlotPrice(courtId: string, startTime: string) {
  await getCourt(courtId)
  await prisma.courtSlotPrice.deleteMany({ where: { courtId, startTime } })
  return { ok: true as const }
}
