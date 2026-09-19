import { randomUUID } from 'crypto'
import { prisma } from '../config/database'
import { getTenantId } from '../config/tenant-context'
import { timeToMinutes, closingTimeToMinutes } from '../utils/date'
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

// Turnos ativos do tenant, restritos aos que esta quadra atende
// (Court.enabledShiftKeys) — "[]" (padrão) não restringe nada, todos os
// turnos ativos do tenant valem. Fonte usada por disponibilidade,
// precificação e pela checagem de "estabelecimento aberto" quando uma
// quadra específica está em jogo.
export async function getShiftsForCourt(
  tenantId: string | null | undefined,
  enabledShiftKeysJson: string,
): Promise<ShiftDTO[]> {
  const shifts = await getActiveShifts(tenantId)
  const allowed = parseEnabledShiftKeys(enabledShiftKeysJson)
  if (allowed.length === 0) return shifts
  return shifts.filter((s) => allowed.includes(s.key))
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
