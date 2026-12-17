import { prisma } from '../shared/config/database'
import { timeToMinutes, closingTimeToMinutes } from '../shared/lib/date'
import { getActiveShifts, parseEnabledShiftKeys } from './shift.service'
import { getBookingDuration } from './establishment.service'
import { getTenantId } from '../shared/config/tenant-context'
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
  rotating: boolean
  capacity: number | null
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
  { name: 'Manhã', startTime: '06:00', endTime: '12:00', active: true, premium: false, price: null, promoPrice: null, promoLabel: null, cleanupMinutes: 0, rotating: false, capacity: null, sortOrder: 0 },
  { name: 'Tarde', startTime: '12:00', endTime: '18:00', active: true, premium: false, price: null, promoPrice: null, promoLabel: null, cleanupMinutes: 0, rotating: false, capacity: null, sortOrder: 1 },
  { name: 'Horário nobre', startTime: '18:00', endTime: '21:00', active: true, premium: true, price: null, promoPrice: null, promoLabel: null, cleanupMinutes: 0, rotating: false, capacity: null, sortOrder: 2 },
  { name: 'Noite', startTime: '21:00', endTime: '00:00', active: true, premium: false, price: null, promoPrice: null, promoLabel: null, cleanupMinutes: 0, rotating: false, capacity: null, sortOrder: 3 },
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
        rotating: r.rotating,
        capacity: r.capacity,
        sortOrder: r.sortOrder,
      })),
    }
  }

  // Sugestão: o que a quadra usa HOJE (Turnos da arena que ela atende), pra
  // salvar sem mudar nada de preço/horário. Sem turnos, as 4 faixas padrão.
  // Faixa sem preço próprio herda o valor que a quadra cobra hoje — o preço
  // agora vem só da faixa.
  const interval = court.slotInterval ?? null
  const courtPrice = toNumber(court.pricePerSlot)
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
        price: s.price ?? courtPrice,
        promoPrice: s.promoPrice,
        promoLabel: s.promoLabel,
        intervalMinutes: interval,
        cleanupMinutes: s.bufferMinutes,
        rotating: false,
        capacity: null,
        sortOrder: i,
      }))
    : DEFAULT_COURT_BANDS.map((b) => ({ ...b, id: null, intervalMinutes: interval, price: courtPrice || null }))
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

function toInput(b: CourtBandDTO): CourtBandInput {
  return {
    name: b.name,
    startTime: b.startTime,
    endTime: b.endTime,
    active: b.active,
    premium: b.premium,
    price: b.price ?? 0,
    promoPrice: b.promoPrice,
    promoLabel: b.promoLabel,
    intervalMinutes: b.intervalMinutes,
    cleanupMinutes: b.cleanupMinutes,
    rotating: b.rotating,
    capacity: b.capacity,
  }
}

function assertValid(bands: CourtBandInput[]) {
  const overlap = findBandOverlap(bands)
  if (overlap) {
    throw Object.assign(new Error(`As faixas "${overlap[0]}" e "${overlap[1]}" se sobrepõem`), { statusCode: 400 })
  }
}

// Substitui todas as faixas da quadra pela lista enviada (a tela salva a
// quadra inteira de uma vez). Lista vazia = volta a usar os Turnos da arena.
// Não dá pra transformar em rotativa uma faixa em que a quadra já tem
// agendamento normal marcado (de hoje em diante) no mesmo horário — a
// sessão rotativa ocupa a quadra inteira na faixa.
async function assertRotatingFree(courtId: string, courtName: string, bands: CourtBandInput[]) {
  const rotating = bands.filter((b) => b.active && b.rotating)
  if (rotating.length === 0) return
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const bookings = await prisma.booking.findMany({
    where: { courtId, rotating: false, status: { in: ['CONFIRMED'] }, date: { gte: today } },
    select: { date: true, startTime: true, endTime: true, customerName: true },
    orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
  })
  for (const band of rotating) {
    const start = timeToMinutes(band.startTime)
    const end = closingTimeToMinutes(band.endTime)
    const hit = bookings.find((b) => timeToMinutes(b.startTime) < end && closingTimeToMinutes(b.endTime) > start)
    if (hit) {
      const day = hit.date.toISOString().slice(0, 10).split('-').reverse().join('/')
      throw Object.assign(
        new Error(
          `Não dá para tornar "${band.name}" rotativa em ${courtName}: já existe agendamento de ${hit.customerName} em ${day} às ${hit.startTime}. Cancele ou mude o agendamento antes.`,
        ),
        { statusCode: 409 },
      )
    }
  }
}

export async function setCourtBands(courtId: string, bands: CourtBandInput[]): Promise<CourtBandsView> {
  const court = await getCourtOrThrow(courtId)
  assertValid(bands)
  await assertRotatingFree(courtId, court.name, bands)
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
// A duração de cada quadra NÃO é copiada — só as faixas.
export async function copyBandsToAllCourts(courtId: string): Promise<{ courts: number }> {
  const { bands } = await getCourtBands(courtId)
  const input = bands.map(toInput)
  const courts = await prisma.court.findMany({ where: { deletedAt: null }, select: { id: true } })
  for (const c of courts) await setCourtBands(c.id, input)
  return { courts: courts.length }
}

// ─── Modo "mesmas faixas para todas as quadras" ─────────────────────────────
// Flag court_specific_bands desligada (padrão): a tela edita UM conjunto de
// faixas (e a duração), que é gravado em todas as quadras. Por baixo continua
// sendo faixa por quadra — ligar a flag depois só passa a editar cada uma.

export interface SharedBandsView {
  slotMinutes: number
  configured: boolean
  bands: CourtBandDTO[]
}

// Modelo exibido: a primeira quadra que já tem faixas salvas; sem nenhuma, a
// sugestão da primeira quadra ativa.
export async function getSharedBands(): Promise<SharedBandsView> {
  const courts = await prisma.court.findMany({
    where: { deletedAt: null },
    orderBy: [{ active: 'desc' }, { createdAt: 'asc' }],
    select: { id: true, slotMinutes: true, _count: { select: { bands: true } } },
  })
  if (courts.length === 0) return { slotMinutes: 60, configured: false, bands: [] }
  const source = courts.find((c) => c._count.bands > 0) ?? courts[0]
  const view = await getCourtBands(source.id)
  return { slotMinutes: source.slotMinutes, configured: view.configured, bands: view.bands }
}

export async function setSharedBands(slotMinutes: number, bands: CourtBandInput[]): Promise<SharedBandsView> {
  assertValid(bands)
  // Com a duração única definida em Configurações → Estabelecimento, ela manda.
  const duration = (await getBookingDuration(getTenantId())) ?? slotMinutes
  const courts = await prisma.court.findMany({ where: { deletedAt: null }, select: { id: true } })
  for (const c of courts) {
    await prisma.court.update({ where: { id: c.id }, data: { slotMinutes: duration } })
    await setCourtBands(c.id, bands)
  }
  return getSharedBands()
}

// Quadra nova nasce com a duração e as faixas da arena (as da primeira quadra
// que já tem faixas salvas) — senão ela cairia nos Turnos antigos, sem preço.
export async function applyBandTemplateToNewCourt(courtId: string): Promise<void> {
  const template = await prisma.court.findFirst({
    where: { id: { not: courtId }, deletedAt: null, bands: { some: {} } },
    orderBy: { createdAt: 'asc' },
    select: { id: true, slotMinutes: true },
  })
  if (!template) return
  const duration = (await getBookingDuration(getTenantId())) ?? template.slotMinutes
  await prisma.court.update({ where: { id: courtId }, data: { slotMinutes: duration } })
  const { bands } = await getCourtBands(template.id)
  await setCourtBands(courtId, bands.map(toInput))
}
