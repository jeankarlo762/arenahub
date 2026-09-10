import { prisma, Prisma } from '../config/database'
import { getTenantId } from '../config/tenant-context'

const DAYS = [0, 1, 2, 3, 4, 5, 6]
const DEFAULT = { openTime: '08:00', closeTime: '22:00', active: true }

export interface DayHours {
  dayOfWeek: number
  openTime: string
  closeTime: string
  active: boolean
}

// Horário de um dia específico para um tenant. Se não houver configuração,
// usa o padrão (aberto 08:00–22:00) para não quebrar arenas ainda não configuradas.
export async function getDayHours(
  tenantId: string | null | undefined,
  dayOfWeek: number,
): Promise<{ openTime: string; closeTime: string; active: boolean }> {
  if (!tenantId) return DEFAULT
  const row = await prisma.businessHours.findFirst({ where: { tenantId, dayOfWeek } })
  if (!row) return DEFAULT
  return { openTime: row.openTime, closeTime: row.closeTime, active: row.active }
}

// Mesmo preenchimento de getBusinessHours, mas para um tenantId explícito —
// usada pela rota pública da Landing Page (/api/public/site/:slug), que não
// passa por um request autenticado e por isso não tem getTenantId() disponível.
export async function getBusinessHoursForTenant(tenantId: string): Promise<DayHours[]> {
  const rows = await prisma.businessHours.findMany({ where: { tenantId } })
  return DAYS.map((d) => {
    const row = rows.find((r) => r.dayOfWeek === d)
    return {
      dayOfWeek: d,
      openTime: row?.openTime ?? DEFAULT.openTime,
      closeTime: row?.closeTime ?? DEFAULT.closeTime,
      active: row?.active ?? DEFAULT.active,
    }
  })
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
