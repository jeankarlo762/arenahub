import { prisma } from '../config/database'
import { getTenantId } from '../config/tenant-context'
import { timeToMinutes, closingTimeToMinutes } from '../utils/date'
import { getFeatureFlags } from './feature-flags.service'

// Turnos do dia — 3 chaves fixas, cada uma com sua própria faixa de horário e
// configuração de preço/promoção (independente das Faixas de horário /
// TimePeriod). A promoção de um turno só prevalece quando o cliente
// seleciona 2+ horários dentro dele.
export const SHIFT_KEYS = ['MANHA', 'TARDE', 'NOITE'] as const
export type ShiftKey = (typeof SHIFT_KEYS)[number]

// A promoção do turno só prevalece quando a seleção reúne EXATAMENTE essa
// quantidade de horários dentro dele — com 1 horário, ou com 3+, vale o
// preço normal do turno.
export const SHIFT_PROMO_SLOT_COUNT = 2

export interface ShiftDTO {
  key: ShiftKey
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
}

const DEFAULTS: Record<ShiftKey, { startTime: string; endTime: string }> = {
  MANHA: { startTime: '06:00', endTime: '12:00' },
  TARDE: { startTime: '12:00', endTime: '18:00' },
  NOITE: { startTime: '18:00', endTime: '00:00' },
}

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null
  const n = Number(value)
  return isNaN(n) ? null : n
}

function defaultShift(key: ShiftKey): ShiftDTO {
  return { key, ...DEFAULTS[key], active: true, premium: false, price: null, promoPrice: null, promoLabel: null, bufferMinutes: 0 }
}

interface ShiftRow {
  key: string
  startTime: string
  endTime: string
  active: boolean
  premium: boolean
  price: unknown
  promoPrice: unknown
  promoLabel: string | null
  bufferMinutes: number
}

function serialize(row: ShiftRow): ShiftDTO {
  return {
    key: row.key as ShiftKey,
    startTime: row.startTime,
    endTime: row.endTime,
    active: row.active,
    premium: row.premium,
    price: toNumber(row.price),
    promoPrice: toNumber(row.promoPrice),
    promoLabel: row.promoLabel,
    bufferMinutes: row.bufferMinutes,
  }
}

// Preenche com o padrão (ativo, horário padrão, sem preço) qualquer turno
// que o tenant ainda não salvou — sem isso, um tenant que nunca abriu
// Configurações → Horários não tem NENHUMA linha na tabela Shift, e
// `getActiveShifts` (que só lê o banco) devolveria lista vazia, fechando a
// arena inteira até alguém salvar os turnos manualmente uma vez.
function fillDefaults(rows: ShiftRow[]): ShiftDTO[] {
  return SHIFT_KEYS.map((key) => {
    const row = rows.find((r) => r.key === key)
    return row ? serialize(row) : defaultShift(key)
  })
}

// Lista os 3 turnos (preenchendo com o padrão os que ainda não foram
// salvos), pro painel de Configurações → Horários.
export async function getShifts(): Promise<ShiftDTO[]> {
  const tenantId = getTenantId()
  const rows = tenantId ? await prisma.shift.findMany({ where: { tenantId } }) : []
  return fillDefaults(rows)
}

export interface SetShiftsInput {
  key: ShiftKey
  startTime: string
  endTime: string
  active: boolean
  premium: boolean
  price: number | null
  promoPrice: number | null
  promoLabel: string | null
  bufferMinutes: number
}

export async function saveShifts(shifts: SetShiftsInput[]): Promise<ShiftDTO[]> {
  const tenantId = getTenantId()
  if (!tenantId) throw Object.assign(new Error('Arena não identificada'), { statusCode: 403 })

  await prisma.$transaction(
    shifts.map((s) =>
      prisma.shift.upsert({
        where: { tenantId_key: { tenantId, key: s.key } },
        create: {
          tenantId,
          key: s.key,
          startTime: s.startTime,
          endTime: s.endTime,
          active: s.active,
          premium: s.premium,
          price: s.price,
          promoPrice: s.promoPrice,
          promoLabel: s.promoLabel,
          bufferMinutes: s.bufferMinutes,
        },
        update: {
          startTime: s.startTime,
          endTime: s.endTime,
          active: s.active,
          premium: s.premium,
          price: s.price,
          promoPrice: s.promoPrice,
          promoLabel: s.promoLabel,
          bufferMinutes: s.bufferMinutes,
        },
      }),
    ),
  )

  return getShifts()
}

// Turnos ativos do tenant — fonte única usada tanto pra saber se o
// estabelecimento está aberto (união dos turnos ativos, ver
// business-hours.service.ts) quanto pra precificação/agrupamento da grade.
// Um turno sem preço/promoção configurados simplesmente não altera o valor
// (ver resolveSlotPricing) — não precisa ser filtrado daqui. Roda sem
// contexto de tenant (link público), por isso o tenantId vem explícito.
export async function getActiveShifts(tenantId: string | null | undefined): Promise<ShiftDTO[]> {
  if (!tenantId) return []
  // Busca as 3 chaves (não só as marcadas active:true no banco) pra poder
  // preencher com o padrão as que o tenant nunca salvou — daí filtra active
  // por cima, já com os defaults aplicados.
  const rows = await prisma.shift.findMany({ where: { tenantId } })
  const shifts = fillDefaults(rows).filter((s) => s.active)
  // Flag "Intervalo entre reservas" desligada (Configurações → Geral) zera o
  // intervalo de todos os turnos — não afeta preço/promoção/duração, só o
  // buffer entre reservas.
  const { booking_buffer: bookingBufferEnabled } = await getFeatureFlags(tenantId)
  return bookingBufferEnabled ? shifts : shifts.map((s) => ({ ...s, bufferMinutes: 0 }))
}

// Lê Court.enabledShiftKeys (JSON) — "[]"/inválido = sem restrição (todos os
// turnos do tenant valem pra essa quadra).
export function parseEnabledShiftKeys(raw: string): ShiftKey[] {
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((k): k is ShiftKey => SHIFT_KEYS.includes(k))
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
