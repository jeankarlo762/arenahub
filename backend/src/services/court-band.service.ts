import { prisma } from '../config/database'
import { timeToMinutes, closingTimeToMinutes } from '../utils/date'
import { getActiveShifts, parseEnabledShiftKeys } from './shift.service'
import type { CourtBandInput } from '../schemas/court-band.schema'

// Faixas de horário por quadra (Configurações → Horários). Ver o comentário
// do model CourtBand em schema.prisma para o significado de cada campo.

export interface CourtBandDTO {
  id: string | null // null = sugestão ainda não salva
  name: string
  startTime: string
  endTime: string
  active: boolean
  premium: boolean
  price: number | null
  promoPrice: number | null
  promoLabel: string | null
  intervalMinutes: number | null
  cleanupMinutes: number
  sortOrder: number
}

export interface CourtBandsView {
  courtId: string
  // false = a quadra ainda não tem faixas salvas: `bands` é uma sugestão
  // (montada a partir dos Turnos da arena, ou as 4 faixas padrão) e a quadra
  // continua usando os Turnos até alguém salvar.
  configured: boolean
  bands: CourtBandDTO[]
}

// Faixas padrão para uma quadra sem turnos de origem — editáveis.
export const DEFAULT_COURT_BANDS: Omit<CourtBandDTO, 'id' | 'intervalMinutes'>[] = [
  { name: 'Manhã', startTime: '06:00', endTime: '12:00', active: true, premium: false, price: null, promoPrice: null, promoLabel: null, cleanupMinutes: 0, sortOrder: 0 },
  { name: 'Tarde', startTime: '12:00', endTime: '18:00', active: true, premium: false, price: null, promoPrice: null, promoLabel: null, cleanupMinutes: 0, sortOrder: 1 },
  { name: 'Horário nobre', startTime: '18:00', endTime: '21:00', active: true, premium: true, price: null, promoPrice: null, promoLabel: null, cleanupMinutes: 0, sortOrder: 2 },
  { name: 'Noite', startTime: '21:00', endTime: '00:00', active: true, premium: false, price: null, promoPrice: null, promoLabel: null, cleanupMinutes: 0, sortOrder: 3 },
]

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null
  const n = Number(value)
  return isNaN(n) ? null : n
}

async function getCourtOrThrow(courtId: string) {
  // findFirst passa pelo filtro automático de tenant/unidade (config/database.ts).
  const court = await prisma.court.findFirst({ where: { id: courtId, deletedAt: null } })
  if (!court) throw Object.assign(new Error('Quadra não encontrada'), { statusCode: 404 })
  return court
}

export async function getCourtBands(courtId: string): Promise<CourtBandsView> {
  const court = await getCourtOrThrow(courtId)
  const rows = await prisma.courtBand.findMany({
    where: { courtId },
    orderBy: [{ sortOrder: 'asc' }, { startTime: 'asc' }],
  })
  if (rows.length > 0) {
    return {
      courtId,
      configured: true,
      bands: rows.map((r) => ({
        id: r.id,
        name: r.name,
        startTime: r.startTime,
        endTime: r.endTime,
        active: r.active,
        premium: r.premium,
        price: toNumber(r.price),
        promoPrice: toNumber(r.promoPrice),
        promoLabel: r.promoLabel,
        intervalMinutes: r.intervalMinutes,
        cleanupMinutes: r.cleanupMinutes,
        sortOrder: r.sortOrder,
      })),
    }
  }

  // Sugestão: o que a quadra usa HOJE (Turnos da arena que ela atende), pra
  // salvar sem mudar nada de preço/horário. Sem turnos, as 4 faixas padrão.
  const interval = court.slotInterval ?? null
  const shifts = await getActiveShifts(court.tenantId)
  const allowed = parseEnabledShiftKeys(court.enabledShiftKeys)
  const source = allowed.length === 0 ? shifts : shifts.filter((s) => allowed.includes(s.key))
  const bands: CourtBandDTO[] = source.length > 0
    ? source.map((s, i) => ({
        id: null,
        name: s.name,
        startTime: s.startTime,
        endTime: s.endTime,
        active: true,
        premium: s.premium,
        price: s.price,
        promoPrice: s.promoPrice,
        promoLabel: s.promoLabel,
        intervalMinutes: interval,
        cleanupMinutes: s.bufferMinutes,
        sortOrder: i,
      }))
    : DEFAULT_COURT_BANDS.map((b) => ({ ...b, id: null, intervalMinutes: interval }))
  return { courtId, configured: false, bands }
}

// Duas faixas ATIVAS da mesma quadra não podem se sobrepor — senão um mesmo
// horário cairia em duas faixas com preços diferentes.
export function findBandOverlap(bands: Pick<CourtBandInput, 'name' | 'startTime' | 'endTime' | 'active'>[]): [string, string] | null {
  const active = bands
    .filter((b) => b.active)
    .map((b) => ({ name: b.name, start: timeToMinutes(b.startTime), end: closingTimeToMinutes(b.endTime) }))
    .sort((a, b) => a.start - b.start)
  for (let i = 1; i < active.length; i++) {
    if (active[i].start < active[i - 1].end) return [active[i - 1].name, active[i].name]
  }
  return null
}

function assertValid(bands: CourtBandInput[]) {
  const overlap = findBandOverlap(bands)
  if (overlap) {
    throw Object.assign(new Error(`As faixas "${overlap[0]}" e "${overlap[1]}" se sobrepõem`), { statusCode: 400 })
  }
}

// Substitui todas as faixas da quadra pela lista enviada (a tela salva a
// quadra inteira de uma vez). Lista vazia = volta a usar os Turnos da arena.
export async function setCourtBands(courtId: string, bands: CourtBandInput[]): Promise<CourtBandsView> {
  await getCourtOrThrow(courtId)
  assertValid(bands)
  await prisma.$transaction(async (tx) => {
    await tx.courtBand.deleteMany({ where: { courtId } })
    for (const [i, b] of bands.entries()) {
      await tx.courtBand.create({ data: { ...b, courtId, sortOrder: i } })
    }
  })
  return getCourtBands(courtId)
}

// "Copiar para todas as quadras": as faixas desta quadra (salvas ou a
// sugestão) passam a valer também nas outras quadras ativas da arena.
// Duração e valor padrão de cada quadra NÃO são copiados — cada uma mantém
// os seus; só as faixas (horários, intervalo, preço próprio, promoção,
// limpeza).
export async function copyBandsToAllCourts(courtId: string): Promise<{ courts: number }> {
  const { bands } = await getCourtBands(courtId)
  const input: CourtBandInput[] = bands.map((b) => ({
    name: b.name,
    startTime: b.startTime,
    endTime: b.endTime,
    active: b.active,
    premium: b.premium,
    price: b.price,
    promoPrice: b.promoPrice,
    promoLabel: b.promoLabel,
    intervalMinutes: b.intervalMinutes,
    cleanupMinutes: b.cleanupMinutes,
  }))
  const courts = await prisma.court.findMany({ where: { deletedAt: null }, select: { id: true } })
  for (const c of courts) await setCourtBands(c.id, input)
  return { courts: courts.length }
}
