import { prisma } from '../shared/config/database'

// Preço individual por horário de início — sobrescreve court.pricePerSlot
// apenas para aquele horário específico. A UI de criar/editar isso foi
// removida (só dá pra precificar por faixa de horário agora, ver
// time-period.service.ts), mas registros já existentes continuam valendo
// como fallback abaixo de uma faixa — por isso esse lookup permanece.

// Usado pela resolução de preço de slot (availability/booking) — formato de
// lookup rápido em vez de array.
export async function getCourtSlotPriceMap(courtId: string): Promise<Record<string, number>> {
  const rows = await prisma.courtSlotPrice.findMany({ where: { courtId } })
  const map: Record<string, number> = {}
  for (const row of rows) map[row.startTime] = Number(row.price)
  return map
}
