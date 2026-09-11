import { prisma } from '../config/database'
import { getTenantId } from '../config/tenant-context'
import { timeToMinutes, closingTimeToMinutes } from '../utils/date'

// Turnos do dia — 3 chaves fixas, cada uma com sua própria faixa de horário e
// configuração de preço/promoção (independente das Faixas de horário /
// TimePeriod). A promoção de um turno só prevalece quando o cliente
// seleciona 2+ horários dentro dele.
export const SHIFT_KEYS = ['MANHA', 'TARDE', 'NOITE'] as const
export type ShiftKey = (typeof SHIFT_KEYS)[number]

// Quantidade mínima de horários selecionados dentro do turno pra a promoção
// prevalecer sobre o preço normal — com 1 horário só, vale o preço cheio.
export const MIN_SLOTS_FOR_SHIFT_PROMO = 2

export interface ShiftDTO {
  key: ShiftKey
  startTime: string
  endTime: string
  active: boolean
  premium: boolean
  price: number | null
  promoPrice: number | null
  promoLabel: string | null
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
  return { key, ...DEFAULTS[key], active: true, premium: false, price: null, promoPrice: null, promoLabel: null }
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
  }
}

// Lista os 3 turnos (preenchendo com o padrão os que ainda não foram
// salvos), pro painel de Configurações → Horários.
export async function getShifts(): Promise<ShiftDTO[]> {
  const tenantId = getTenantId()
  const rows = tenantId ? await prisma.shift.findMany({ where: { tenantId } }) : []
  return SHIFT_KEYS.map((key) => {
    const row = rows.find((r) => r.key === key)
    return row ? serialize(row) : defaultShift(key)
  })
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
        },
        update: {
          startTime: s.startTime,
          endTime: s.endTime,
          active: s.active,
          premium: s.premium,
          price: s.price,
          promoPrice: s.promoPrice,
          promoLabel: s.promoLabel,
        },
      }),
    ),
  )

  return getShifts()
}

// Usada pela disponibilidade/precificação — inclusive pelo link público, que
// roda sem contexto de tenant, por isso o tenantId vem explícito.
export async function getActiveShifts(tenantId: string | null | undefined): Promise<ShiftDTO[]> {
  if (!tenantId) return []
  const rows = await prisma.shift.findMany({ where: { tenantId, active: true } })
  return rows.map(serialize).filter((s) => s.price !== null || s.promoPrice !== null)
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
