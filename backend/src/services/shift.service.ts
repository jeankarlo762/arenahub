import { randomUUID } from 'crypto'
import { prisma } from '../shared/config/database'
import { getTenantId } from '../shared/config/tenant-context'
import { timeToMinutes, closingTimeToMinutes, minutesToTime } from '../shared/lib/date'
import { getFeatureFlags } from './feature-flags.service'

// Turnos do dia — o tenant pode criar, editar e excluir quantos quiser, cada
// um com sua própria faixa de horário e configuração de preço/promoção
// (independente das Faixas de horário / TimePeriod). A promoção de um turno
// só prevalece quando o cliente seleciona 2+ horários dentro dele.
//
// Um tenant novo (que nunca abriu Configurações → Horários) começa com 3
// turnos sugeridos — Manhã/Tarde/Noite — só pra não abrir a tela vazia; eles
// só existem de verdade no banco quando o tenant salva algo (cria, edita ou
// mesmo só confirma um deles). A partir daí a lista é inteiramente o que o
// tenant configurou — pode ficar com 1, com 5, com 0 (o que fecha a arena).
export const SHIFT_KEYS = ['MANHA', 'TARDE', 'NOITE'] as const
export type ShiftKey = (typeof SHIFT_KEYS)[number]

// A promoção do turno só prevalece quando a seleção reúne EXATAMENTE essa
// quantidade de horários dentro dele — com 1 horário, ou com 3+, vale o
// preço normal do turno.
export const SHIFT_PROMO_SLOT_COUNT = 2

export interface ShiftDTO {
  key: string
  name: string
  startTime: string
  endTime: string
  active: boolean
  premium: boolean
  price: number | null
  promoPrice: number | null
  promoLabel: string | null
  // Intervalo (minutos) entre duas reservas consecutivas dentro deste turno —
  // substitui o antigo intervalo por dia do Horário de funcionamento
  // (removido; o estabelecimento agora fica sempre aberto, todo dia, dentro
  // da união dos turnos ativos).
  bufferMinutes: number
  sortOrder: number
  // Passo dos horários dentro da faixa e unidade do adicional (minutos) —
  // só existe nas faixas da quadra (CourtBand). null = usa o passo da quadra
  // (Court.slotInterval) ou, sem ele, a duração da reserva.
  intervalMinutes: number | null
  // Faixa rotativa (só faixas da quadra): a faixa inteira é uma sessão com
  // valor por pessoa (`price`) e limite de vagas (`capacity`, null = livre).
  rotating: boolean
  capacity: number | null
}

const DEFAULT_SUGGESTIONS: { key: ShiftKey; name: string; startTime: string; endTime: string; sortOrder: number }[] = [
  { key: 'MANHA', name: 'Manhã', startTime: '06:00', endTime: '12:00', sortOrder: 0 },
  { key: 'TARDE', name: 'Tarde', startTime: '12:00', endTime: '18:00', sortOrder: 1 },
  { key: 'NOITE', name: 'Noite', startTime: '18:00', endTime: '00:00', sortOrder: 2 },
]

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null
  const n = Number(value)
  return isNaN(n) ? null : n
}

function suggestedShift(s: (typeof DEFAULT_SUGGESTIONS)[number]): ShiftDTO {
  return {
    key: s.key,
    name: s.name,
    startTime: s.startTime,
    endTime: s.endTime,
    active: true,
    premium: false,
    price: null,
    promoPrice: null,
    promoLabel: null,
    bufferMinutes: 0,
    sortOrder: s.sortOrder,
    intervalMinutes: null,
    rotating: false,
    capacity: null,
  }
}

interface ShiftRow {
  key: string
  name: string
  startTime: string
  endTime: string
  active: boolean
  premium: boolean
  price: unknown
  promoPrice: unknown
  promoLabel: string | null
  bufferMinutes: number
  sortOrder: number
}

function serialize(row: ShiftRow): ShiftDTO {
  return {
    key: row.key,
    name: row.name,
    startTime: row.startTime,
    endTime: row.endTime,
    active: row.active,
    premium: row.premium,
    price: toNumber(row.price),
    promoPrice: toNumber(row.promoPrice),
    promoLabel: row.promoLabel,
    bufferMinutes: row.bufferMinutes,
    sortOrder: row.sortOrder,
    intervalMinutes: null,
    rotating: false,
    capacity: null,
  }
}

async function fetchRows(tenantId: string) {
  return prisma.shift.findMany({ where: { tenantId }, orderBy: [{ sortOrder: 'asc' }, { updatedAt: 'asc' }] })
}

// Lista os turnos do tenant, pro painel de Configurações → Horários. Um
// tenant sem nenhum turno salvo ainda vê as 3 sugestões padrão (não
// persistidas) — assim que ele cria/edita/exclui algo, a lista passa a ser
// só o que está no banco.
export async function getShifts(): Promise<ShiftDTO[]> {
  const tenantId = getTenantId()
  if (!tenantId) return []
  const rows = await fetchRows(tenantId)
  if (rows.length === 0) return DEFAULT_SUGGESTIONS.map(suggestedShift)
  return rows.map(serialize)
}

export interface ShiftInput {
  name: string
  startTime: string
  endTime: string
  active: boolean
  premium: boolean
  price: number | null
  promoPrice: number | null
  promoLabel: string | null
  bufferMinutes: number
}

export async function createShift(input: ShiftInput): Promise<ShiftDTO> {
  const tenantId = getTenantId()
  if (!tenantId) throw Object.assign(new Error('Arena não identificada'), { statusCode: 403 })

  const existing = await fetchRows(tenantId)
  const nextSortOrder = existing.length === 0 ? 0 : Math.max(...existing.map((r) => r.sortOrder)) + 1
  const row = await prisma.shift.create({
    data: { tenantId, key: randomUUID(), sortOrder: nextSortOrder, ...input },
  })
  return serialize(row)
}

export async function updateShift(key: string, input: ShiftInput): Promise<ShiftDTO> {
  const tenantId = getTenantId()
  if (!tenantId) throw Object.assign(new Error('Arena não identificada'), { statusCode: 403 })

  const existing = await prisma.shift.findUnique({ where: { tenantId_key: { tenantId, key } } })
  if (!existing) {
    // Turno ainda não existe no banco (era uma das 3 sugestões padrão) —
    // "editar" uma sugestão é, na prática, criá-la com essa key sugerida.
    const suggestion = DEFAULT_SUGGESTIONS.find((s) => s.key === key)
    const row = await prisma.shift.create({
      data: { tenantId, key, sortOrder: suggestion?.sortOrder ?? 0, ...input },
    })
    return serialize(row)
  }

  const row = await prisma.shift.update({ where: { tenantId_key: { tenantId, key } }, data: input })
  return serialize(row)
}

export async function deleteShift(key: string): Promise<void> {
  const tenantId = getTenantId()
  if (!tenantId) throw Object.assign(new Error('Arena não identificada'), { statusCode: 403 })

  await prisma.shift.deleteMany({ where: { tenantId, key } })
}

// Turnos ativos do tenant — fonte única usada tanto pra saber se o
// estabelecimento está aberto (união dos turnos ativos, ver
// business-hours.service.ts) quanto pra precificação/agrupamento da grade.
// Um turno sem preço/promoção configurados simplesmente não altera o valor
// (ver resolveSlotPricing) — não precisa ser filtrado daqui. Roda sem
// contexto de tenant (link público), por isso o tenantId vem explícito.
export async function getActiveShifts(tenantId: string | null | undefined): Promise<ShiftDTO[]> {
  if (!tenantId) return []
  const rows = await fetchRows(tenantId)
  const shifts = (rows.length === 0 ? DEFAULT_SUGGESTIONS.map(suggestedShift) : rows.map(serialize)).filter(
    (s) => s.active,
  )
  // Flag "Intervalo entre reservas" desligada (Configurações → Geral) zera o
  // intervalo de todos os turnos — não afeta preço/promoção/duração, só o
  // buffer entre reservas.
  const { booking_buffer: bookingBufferEnabled } = await getFeatureFlags(tenantId)
  return bookingBufferEnabled ? shifts : shifts.map((s) => ({ ...s, bufferMinutes: 0 }))
}

// Lê Court.enabledShiftKeys (JSON) — "[]"/inválido = sem restrição (todos os
// turnos do tenant valem pra essa quadra). As keys são geradas por turno
// (não um enum fixo), então aqui só valida o formato do JSON — uma key que
// não corresponde a nenhum turno ativo simplesmente não bate com nada nos
// filtros abaixo, sem quebrar nada.
export function parseEnabledShiftKeys(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((k): k is string => typeof k === 'string' && k.length > 0)
  } catch {
    return []
  }
}

// Quadra em jogo pra resolver as faixas/turnos dela. `id` ausente (ou quadra
// sem nenhuma faixa própria salva) = cai nos Turnos da arena, restritos por
// enabledShiftKeys — o comportamento anterior às faixas por quadra.
export interface CourtShiftScope {
  id?: string | null
  tenantId: string | null | undefined
  enabledShiftKeys?: string | null
}

// Faixas/turnos que valem pra esta quadra — fonte usada por disponibilidade,
// precificação e pela checagem de "estabelecimento aberto".
// 1) Quadra com faixas próprias (CourtBand) salvas: só elas (as ativas).
// 2) Senão: Turnos ativos da arena, restritos aos que a quadra atende
//    (Court.enabledShiftKeys; "[]" não restringe nada).
// A flag "Intervalo entre reservas" desligada zera o tempo de limpeza nos
// dois casos. Roda sem contexto de tenant (link público), por isso filtra
// explicitamente por courtId/tenantId.
export async function getShiftsForCourt(court: CourtShiftScope): Promise<ShiftDTO[]> {
  if (court.id) {
    const bands = await prisma.courtBand.findMany({
      where: { courtId: court.id },
      orderBy: [{ sortOrder: 'asc' }, { startTime: 'asc' }],
    })
    if (bands.length > 0) {
      const active = bands.filter((b) => b.active).map(serializeBand)
      const { booking_buffer: bookingBufferEnabled } = await getFeatureFlags(court.tenantId ?? null)
      return bookingBufferEnabled ? active : active.map((s) => ({ ...s, bufferMinutes: 0 }))
    }
  }
  const shifts = await getActiveShifts(court.tenantId)
  const allowed = parseEnabledShiftKeys(court.enabledShiftKeys ?? '[]')
  if (allowed.length === 0) return shifts
  return shifts.filter((s) => allowed.includes(s.key))
}

interface CourtBandRow {
  id: string
  name: string
  startTime: string
  endTime: string
  active: boolean
  premium: boolean
  price: unknown
  promoPrice: unknown
  promoLabel: string | null
  intervalMinutes: number | null
  cleanupMinutes: number
  rotating: boolean
  capacity: number | null
  sortOrder: number
}

// Faixa da quadra no mesmo formato de um turno — o resto do sistema
// (disponibilidade, preço, promoção, limpeza) não precisa saber a diferença.
export function serializeBand(row: CourtBandRow): ShiftDTO {
  return {
    key: row.id,
    name: row.name,
    startTime: row.startTime,
    endTime: row.endTime,
    active: row.active,
    premium: row.premium,
    price: toNumber(row.price),
    promoPrice: toNumber(row.promoPrice),
    promoLabel: row.promoLabel,
    bufferMinutes: row.cleanupMinutes,
    sortOrder: row.sortOrder,
    intervalMinutes: row.intervalMinutes,
    rotating: row.rotating,
    capacity: row.capacity,
  }
}

// Próxima borda de faixa (início ou fim) estritamente depois de `minute` —
// usada pra cobrar proporcionalmente quando uma reserva atravessa de uma
// faixa pra outra no meio de um horário (ex.: 17:30–18:30, metade na Tarde e
// metade no Horário nobre). null = nenhuma borda depois.
export function nextShiftBoundaryAfter(shifts: ShiftDTO[], minute: number): number | null {
  let next: number | null = null
  for (const s of shifts) {
    for (const edge of [timeToMinutes(s.startTime), closingTimeToMinutes(s.endTime)]) {
      if (edge > minute && (next === null || edge < next)) next = edge
    }
  }
  return next
}

// Turno cujo intervalo [startTime, endTime) contém o horário de início do
// slot pedido — "00:00" no fim do turno (Noite) é meia-noite (fim do dia),
// mesma convenção do horário de funcionamento.
export function findShiftForTime(shifts: ShiftDTO[], slotStart: string): ShiftDTO | null {
  const start = timeToMinutes(slotStart)
  return (
    shifts.find((s) => start >= timeToMinutes(s.startTime) && start < closingTimeToMinutes(s.endTime)) ?? null
  )
}

// Intervalo (minutos) do turno em que este horário cai — 0 se nenhum turno
// ativo cobrir esse horário. Usado pra estender a janela ocupada de uma
// reserva existente (o turno DELA, não o do novo horário sendo checado).
export function getBufferForTime(shifts: ShiftDTO[], slotStart: string): number {
  return findShiftForTime(shifts, slotStart)?.bufferMinutes ?? 0
}

// Horários de início oferecidos no dia, faixa a faixa: cada faixa usa o
// próprio passo (intervalMinutes; sem ele, `fallbackStep` — o passo da
// quadra) a partir do início dela, e todo horário precisa caber inteiro
// (duração da reserva) antes do fechamento do dia. Um horário pode começar
// no fim de uma faixa e terminar na seguinte (ex.: 17:30–18:30) — o preço
// é dividido proporcionalmente (ver resolveBookingPricing).
export function generateShiftSlots(
  shifts: ShiftDTO[],
  closeTime: string,
  durationMinutes: number,
  fallbackStep: number,
): string[] {
  const dayEnd = closingTimeToMinutes(closeTime)
  const starts = new Set<number>()
  for (const shift of shifts) {
    if (shift.rotating) continue // faixa rotativa = uma sessão só (ver rotatingSessions)
    const step = shift.intervalMinutes && shift.intervalMinutes > 0 ? shift.intervalMinutes : fallbackStep
    if (step <= 0) continue
    const shiftEnd = closingTimeToMinutes(shift.endTime)
    for (let t = timeToMinutes(shift.startTime); t < shiftEnd; t += step) {
      // Mesma regra de generateSlots: nunca termina exatamente na virada do
      // dia ("24:00" não é um horário real pro cliente).
      if (t + durationMinutes > dayEnd || t + durationMinutes === 1440) continue
      starts.add(t)
    }
  }
  return [...starts].sort((a, b) => a - b).map(minutesToTime)
}

// Sessões rotativas do dia: uma por faixa rotativa, cobrindo a faixa inteira.
export function rotatingSessions(shifts: ShiftDTO[]): ShiftDTO[] {
  return shifts.filter((s) => s.rotating)
}

// Um horário normal [start, start+duration) não pode invadir uma faixa
// rotativa — nela a quadra é da sessão rotativa.
export function overlapsRotating(shifts: ShiftDTO[], startMin: number, endMin: number): ShiftDTO | null {
  return (
    shifts.find(
      (s) => s.rotating && startMin < closingTimeToMinutes(s.endTime) && endMin > timeToMinutes(s.startTime),
    ) ?? null
  )
}
