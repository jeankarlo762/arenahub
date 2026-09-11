import { prisma, Prisma } from '../config/database'
import { getTenantId } from '../config/tenant-context'
import { getFeatureFlags } from './feature-flags.service'

const DAYS = [0, 1, 2, 3, 4, 5, 6]
const DEFAULT = { openTime: '08:00', closeTime: '22:00', active: true, bufferMinutes: 0 }

export interface DayHours {
  dayOfWeek: number
  openTime: string
  closeTime: string
  active: boolean
  bufferMinutes: number
}

// Horário de um dia específico para um tenant. Se não houver configuração,
// usa o padrão (aberto 08:00–22:00) para não quebrar arenas ainda não configuradas.
export async function getDayHours(
  tenantId: string | null | undefined,
  dayOfWeek: number,
): Promise<{ openTime: string; closeTime: string; active: boolean; bufferMinutes: number }> {
  if (!tenantId) return DEFAULT
  const row = await prisma.businessHours.findFirst({ where: { tenantId, dayOfWeek } })
  if (!row) return DEFAULT
  // Flag "Intervalo entre reservas" (Configurações → Geral) desligada volta
  // ao comportamento de sempre, sem intervalo entre reservas.
  const { booking_buffer: bookingBufferEnabled } = await getFeatureFlags(tenantId)
  return {
    openTime: row.openTime,
    closeTime: row.closeTime,
    active: row.active,
    bufferMinutes: bookingBufferEnabled ? row.bufferMinutes : 0,
  }
}

// Lista os 7 dias (preenchendo com o padrão os que ainda não foram salvos).
// `tx` opcional: quando chamado de dentro de uma transação do chamador (ex:
// provisionamento do Pipeline), lê pelo mesmo client pra ver dados ainda não
// commitados.
export async function getBusinessHours(tx?: Prisma.TransactionClient): Promise<DayHours[]> {
  const tenantId = getTenantId()
  const db = tx ?? prisma
  const rows = tenantId ? await db.businessHours.findMany({ where: { tenantId } }) : []
  return DAYS.map((d) => {
    const row = rows.find((r) => r.dayOfWeek === d)
    return {
      dayOfWeek: d,
      openTime: row?.openTime ?? DEFAULT.openTime,
      closeTime: row?.closeTime ?? DEFAULT.closeTime,
      active: row?.active ?? DEFAULT.active,
      bufferMinutes: row?.bufferMinutes ?? DEFAULT.bufferMinutes,
    }
  })
}

// `tx` opcional: quando informado, assume que já está dentro de uma transação
// gerenciada pelo chamador (o client de transação não tem `$transaction`
// próprio, então as duas operações rodam sequenciais nele em vez de abrir uma
// nova transação aninhada).
export async function setBusinessHours(hours: DayHours[], tx?: Prisma.TransactionClient): Promise<DayHours[]> {
  const tenantId = getTenantId()
  if (!tenantId) throw Object.assign(new Error('Arena não identificada'), { statusCode: 403 })

  const data = hours.map((h) => ({
    tenantId,
    dayOfWeek: h.dayOfWeek,
    openTime: h.openTime,
    closeTime: h.closeTime,
    active: h.active,
    bufferMinutes: h.bufferMinutes,
  }))

  if (tx) {
    await tx.businessHours.deleteMany({ where: { tenantId } })
    await tx.businessHours.createMany({ data })
  } else {
    await prisma.$transaction([
      prisma.businessHours.deleteMany({ where: { tenantId } }),
      prisma.businessHours.createMany({ data }),
    ])
  }

  return getBusinessHours(tx)
}
