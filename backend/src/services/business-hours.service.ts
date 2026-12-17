import { prisma, Prisma } from '../shared/config/database'
import { getTenantId } from '../shared/config/tenant-context'
import { timeToMinutes, closingTimeToMinutes, minutesToTime } from '../shared/lib/date'
import { getShiftsForCourt, CourtShiftScope } from './shift.service'
import { getOpeningWindow } from './establishment.service'

const DAYS = [0, 1, 2, 3, 4, 5, 6]
const DEFAULT = { openTime: '08:00', closeTime: '22:00', active: true, bufferMinutes: 0 }
const CLOSED = { openTime: '00:00', closeTime: '00:00', active: false, bufferMinutes: 0 }

// `active` decide se o estabelecimento atende naquele dia da semana (ver
// getDayHours abaixo). `openTime`/`closeTime`/`bufferMinutes` continuam
// gravados por compatibilidade com o provisionamento do Pipeline (briefing
// técnico), mas não influenciam mais o horário efetivo — esse vem da união
// dos Turnos (Configurações → Horários → Turnos).
export interface DayHours {
  dayOfWeek: number
  openTime: string
  closeTime: string
  active: boolean
  bufferMinutes: number
}

// O estabelecimento (ou uma quadra específica, quando `court` é informada)
// fica aberto dentro da união das faixas/turnos que valem pra ela (faixas da
// quadra em Configurações → Horários; sem faixa salva, os Turnos da arena —
// ver getShiftsForCourt), nos dias da semana
// que ela atende (Configurações da quadra — "[]" = todos os dias) E que o
// estabelecimento como um todo atende (Configurações → Horários → Dias da
// semana, BusinessHours.active). Sem nenhum turno ativo, fora dos dias
// habilitados na quadra, ou num dia fechado no estabelecimento, fica fechado.
export async function getDayHours(
  tenantId: string | null | undefined,
  dayOfWeek: number,
  court?: Omit<CourtShiftScope, 'tenantId'> & { enabledWeekdays?: string | null },
): Promise<{ openTime: string; closeTime: string; active: boolean; bufferMinutes: number }> {
  if (!tenantId) return DEFAULT
  if (!isWeekdayEnabled(dayOfWeek, court?.enabledWeekdays ?? '[]')) return CLOSED
  if (!(await isEstablishmentOpenOnDay(tenantId, dayOfWeek))) return CLOSED
  const shifts = await getShiftsForCourt({ id: court?.id, tenantId, enabledShiftKeys: court?.enabledShiftKeys })
  if (shifts.length === 0) return CLOSED

  let minStart = Infinity
  let maxEnd = -Infinity
  for (const s of shifts) {
    minStart = Math.min(minStart, timeToMinutes(s.startTime))
    maxEnd = Math.max(maxEnd, closingTimeToMinutes(s.endTime))
  }

  // Horário do estabelecimento (Configurações → Estabelecimento) é um LIMITE: a agenda é a interseção
  // dele com as faixas. Sem interseção, a quadra não abre no dia.
  const opening = await getOpeningWindow(tenantId)
  if (opening) {
    minStart = Math.max(minStart, opening.open)
    maxEnd = Math.min(maxEnd, opening.close)
    if (minStart >= maxEnd) return CLOSED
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

// Dia fechado no cadastro geral (Configurações → Horários → Dias da semana)
// derruba o estabelecimento inteiro nesse dia, mesmo que a quadra em questão
// não tenha nenhuma restrição própria. Sem linha salva pra esse dia, o
// padrão é aberto (mesmo default de `getBusinessHours`).
async function isEstablishmentOpenOnDay(tenantId: string, dayOfWeek: number): Promise<boolean> {
  const row = await prisma.businessHours.findUnique({
    where: { tenantId_dayOfWeek: { tenantId, dayOfWeek } },
    select: { active: true },
  })
  return row?.active ?? DEFAULT.active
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
