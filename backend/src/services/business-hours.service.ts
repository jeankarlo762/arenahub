import { prisma, Prisma } from '../config/database'
import { getTenantId } from '../config/tenant-context'
import { timeToMinutes, closingTimeToMinutes, minutesToTime } from '../utils/date'
import { getShiftsForCourt } from './shift.service'

const DAYS = [0, 1, 2, 3, 4, 5, 6]
const DEFAULT = { openTime: '08:00', closeTime: '22:00', active: true, bufferMinutes: 0 }
const CLOSED = { openTime: '00:00', closeTime: '00:00', active: false, bufferMinutes: 0 }

// Ainda usado pelo provisionamento do Pipeline (briefing técnico) — o
// cadastro por dia da semana continua existindo ali, só não é mais lido pra
// decidir se o estabelecimento está aberto (ver getDayHours acima).
export interface DayHours {
  dayOfWeek: number
  openTime: string
  closeTime: string
  active: boolean
  bufferMinutes: number
}

// O Horário de funcionamento por dia da semana (BusinessHours) foi removido
// — o estabelecimento (ou uma quadra específica, quando `enabledShiftKeys`/
// `enabledWeekdays` são informados) fica aberto dentro da união dos turnos
// que valem pra ela (Configurações → Horários → Turnos), nos dias da semana
// que ela atende (Configurações da quadra — "[]" = todos os dias). Sem
// nenhum turno ativo, ou fora dos dias habilitados, fica fechado.
export async function getDayHours(
  tenantId: string | null | undefined,
  dayOfWeek: number,
  enabledShiftKeys = '[]',
  enabledWeekdays = '[]',
): Promise<{ openTime: string; closeTime: string; active: boolean; bufferMinutes: number }> {
  if (!tenantId) return DEFAULT
  if (!isWeekdayEnabled(dayOfWeek, enabledWeekdays)) return CLOSED
  const shifts = await getShiftsForCourt(tenantId, enabledShiftKeys)
  if (shifts.length === 0) return CLOSED

  let minStart = Infinity
  let maxEnd = -Infinity
  for (const s of shifts) {
    minStart = Math.min(minStart, timeToMinutes(s.startTime))
    maxEnd = Math.max(maxEnd, closingTimeToMinutes(s.endTime))
  }

  return {
    openTime: minutesToTime(minStart),
    // >= 1440 min = meia-noite (fim do dia) — mesma convenção usada em todo o
    // resto do sistema pro horário de fechamento.
    closeTime: maxEnd >= 1440 ? '00:00' : minutesToTime(maxEnd),
    active: true,
    // O intervalo entre reservas agora é configurado por turno (ver
    // shift.service.ts getBufferForTime) — quem checa conflito de horário
    // busca o turno da reserva EXISTENTE e usa o buffer dele, não este valor.
    bufferMinutes: 0,
  }
}

// Lê Court.enabledWeekdays (JSON) — "[]"/inválido = sem restrição (todos os
// dias valem).
function isWeekdayEnabled(dayOfWeek: number, enabledWeekdaysJson: string): boolean {
  try {
    const parsed = JSON.parse(enabledWeekdaysJson)
    if (!Array.isArray(parsed) || parsed.length === 0) return true
    return parsed.includes(dayOfWeek)
  } catch {
    return true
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
