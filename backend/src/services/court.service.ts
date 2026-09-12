import { prisma, Db } from '../config/database'
import { CreateCourtInput, UpdateCourtInput, UpdateScheduleInput } from '../schemas/court.schema'
import { generateSlots, timeToMinutes, closingTimeToMinutes } from '../utils/date'
import { getDayHours } from './business-hours.service'
import { resolveSlotPricing, resolveBookingPricing, TimePeriodDTO } from './time-period.service'
import { getCourtSlotPriceMap } from './court-slot-price.service'
import { getActiveShifts, findShiftForTime, getBufferForTime } from './shift.service'
import {
  listCourtDiscountPromotions,
  pickPromotionForSlot,
  applyPromotionToSlotPrice,
} from './marketing.service'
import { isPaginationRequested, resolvePagination } from '../utils/pagination'

export async function listCourts(filters: { active?: string; type?: string; page?: number; pageSize?: number }) {
  // Quadra "excluída" nunca aparece em nenhuma listagem — diferente de
  // `active`, que o admin ainda enxerga (e pode reverter) em Gerenciar Quadras.
  const where: Record<string, unknown> = { deletedAt: null }
  if (filters.active !== undefined) where.active = filters.active === 'true'
  if (filters.type) where.type = filters.type

  const include = {
    schedules: true,
    photos: { select: { id: true }, orderBy: [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }] },
    _count: { select: { bookings: true } },
  }
  const orderBy = { name: 'asc' as const }

  if (!isPaginationRequested(filters)) {
    return prisma.court.findMany({ where, include, orderBy })
  }

  const { page, pageSize, skip, take } = resolvePagination(filters)
  const [items, total] = await prisma.$transaction([
    prisma.court.findMany({ where, include, orderBy, skip, take }),
    prisma.court.count({ where }),
  ])
  return { items, total, page, pageSize }
}

// Único ponto de leitura de uma quadra por id — usado por praticamente toda
// operação (editar, agenda, fotos, disponibilidade...). Filtrar deletedAt
// aqui, e não só em listCourts/getCourtsOccupancy, é o que garante que uma
// quadra "excluída" fica realmente inacessível em qualquer tela/rota que
// dependa disso — inclusive fecha a brecha de reativar via `active: true`,
// já que updateCourt chama esta função antes de aplicar qualquer mudança.
export async function getCourt(id: string) {
  const court = await prisma.court.findFirst({
    where: { id, deletedAt: null },
    include: {
      schedules: { orderBy: { dayOfWeek: 'asc' } },
      photos: { select: { id: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
    },
  })

  if (!court) {
    throw Object.assign(new Error('Quadra não encontrada'), { statusCode: 404 })
  }

  return court
}

export async function createCourt(data: CreateCourtInput, client: Db = prisma) {
  return client.court.create({ data })
}

export async function updateCourt(id: string, data: UpdateCourtInput) {
  await getCourt(id)
  return prisma.court.update({ where: { id }, data })
}

export async function deactivateCourt(id: string) {
  await getCourt(id)
  return prisma.court.update({ where: { id }, data: { active: false } })
}

// Exclusão do ponto de vista do cliente: a quadra some de toda tela, lista e
// do link público (mesmo filtro de `listCourts`/rotas públicas), mas a linha
// no banco continua existindo — agendamentos, locações e torneios já
// registrados continuam intactos e resolvendo o nome/tipo da quadra
// normalmente em relatórios e históricos. Não é uma exclusão real de SQL.
export async function deleteCourt(id: string) {
  await getCourt(id)
  return prisma.court.update({ where: { id }, data: { active: false, deletedAt: new Date() } })
}

export async function getCourtSchedule(courtId: string) {
  await getCourt(courtId)
  return prisma.schedule.findMany({
    where: { courtId },
    orderBy: { dayOfWeek: 'asc' },
  })
}

export async function updateCourtSchedule(courtId: string, input: UpdateScheduleInput) {
  await getCourt(courtId)

  return prisma.$transaction([
    prisma.schedule.deleteMany({ where: { courtId } }),
    prisma.schedule.createMany({ data: input.schedules.map((s) => ({ ...s, courtId })) }),
  ])
}

// Shared by getCurrentBooking (single court) and getCourtsOccupancy (all courts):
// "now" as a YYYY-MM-DD/HH:MM pair plus the [00:00, 23:59:59] window for today,
// used to find the booking currently in progress.
function currentBookingWindow() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  const today = `${y}-${m}-${d}`
  const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`

  return {
    currentTime,
    startOfDay: new Date(`${today}T00:00:00`),
    endOfDay: new Date(`${today}T23:59:59`),
  }
}

const currentBookingSelect = {
  id: true,
  customerName: true,
  startTime: true,
  endTime: true,
} as const

export async function getCurrentBooking(courtId: string) {
  await getCourt(courtId)

  const { currentTime, startOfDay, endOfDay } = currentBookingWindow()

  const booking = await prisma.booking.findFirst({
    where: {
      courtId,
      date: { gte: startOfDay, lte: endOfDay },
      status: 'CONFIRMED',
      startTime: { lte: currentTime },
      endTime: { gt: currentTime },
    },
    select: currentBookingSelect,
  })

  return { booking, currentTime }
}

// Batched version of getCurrentBooking for every court of the tenant — used by
// the courts list page so it can poll occupancy with a single request instead
// of one per card.
export async function getCourtsOccupancy() {
  const { currentTime, startOfDay, endOfDay } = currentBookingWindow()

  const [courts, bookings] = await Promise.all([
    prisma.court.findMany({ where: { deletedAt: null }, select: { id: true } }),
    prisma.booking.findMany({
      where: {
        date: { gte: startOfDay, lte: endOfDay },
        status: 'CONFIRMED',
        startTime: { lte: currentTime },
        endTime: { gt: currentTime },
      },
      select: { ...currentBookingSelect, courtId: true },
    }),
  ])

  const bookingByCourtId = new Map(
    bookings.map(({ courtId, ...booking }) => [courtId, booking]),
  )

  return courts.map((court) => ({
    courtId: court.id,
    booking: bookingByCourtId.get(court.id) ?? null,
  }))
}

export async function getCourtAvailability(courtId: string, date: string, options: { publicMode?: boolean } = {}) {
  const court = await getCourt(courtId)

  const dateObj = new Date(date + 'T00:00:00')
  const dayOfWeek = dateObj.getDay()

  // Horário do estabelecimento (aplica-se a todas as quadras).
  const hours = await getDayHours(court.tenantId, dayOfWeek)

  if (!hours.active) {
    return { available: false, reason: 'Estabelecimento fechado neste dia', slots: [] }
  }

  const slotMinutes = court.slotMinutes
  // Passo entre os horários mostrados — pode ser menor que a duração da
  // reserva (ex.: mostrar de 30 em 30 min, cada reserva ocupando 1h). Sem
  // configurar, cai no comportamento de sempre (passo = duração).
  const slotInterval = court.slotInterval ?? slotMinutes
  const allSlots = generateSlots(hours.openTime, hours.closeTime, slotInterval, slotMinutes)

  // Faixas de horário foram removidas — preço/promoção agora só vêm dos
  // Turnos (abaixo). `periods` fica vazio pra não quebrar as assinaturas de
  // resolveSlotPricing/resolveBookingPricing, que continuam aceitando-o.
  const periods: TimePeriodDTO[] = []

  // Turnos (Manhã/Tarde/Noite) com preço/promoção próprios.
  const shifts = await getActiveShifts(court.tenantId)

  // Preço individual por horário de início (Configurações → Horários).
  const slotOverrides = await getCourtSlotPriceMap(courtId)

  // Promoções de Marketing que valem nesta quadra/data (desconto por horário).
  const courtPromotions = await listCourtDiscountPromotions(court.tenantId, courtId, date)

  const existingBookings = await prisma.booking.findMany({
    where: {
      courtId,
      date: new Date(date + 'T00:00:00'),
      status: { in: ['CONFIRMED', 'COMPLETED'] },
    },
    select: { id: true, startTime: true, endTime: true, customerName: true, customerPhone: true },
  })

  // Check active rentals for this date
  const dateObj2 = new Date(date + 'T00:00:00')
  const activeRentals = await prisma.rental.findMany({
    where: {
      courtId,
      active: true,
      startDate: { lte: dateObj2 },
      OR: [{ endDate: null }, { endDate: { gte: dateObj2 } }],
    },
    select: { id: true, clientName: true, weekdays: true, slots: true },
  })
  const dayOfWeek2 = dateObj2.getDay()
  // Filter rentals matching today's weekday
  const todayRentalsAll = activeRentals.filter((r) => {
    try {
      const wds: number[] = JSON.parse(r.weekdays)
      return wds.includes(dayOfWeek2)
    } catch {
      return false
    }
  })

  const todayRentals = todayRentalsAll // sem mensalista público, nada libera automaticamente

  const slotsWithStatus = allSlots.map((slotStart) => {
    const slotStartMin = timeToMinutes(slotStart)
    const slotEndMin = slotStartMin + slotMinutes
    const endTime = `${String(Math.floor(slotEndMin / 60)).padStart(2, '0')}:${String(slotEndMin % 60).padStart(2, '0')}`

    // Faixa da arena + promoção do Marketing (a promoção só entra se for mais barata).
    const shift = findShiftForTime(shifts, slotStart)
    const pricing = applyPromotionToSlotPrice(
      resolveSlotPricing(periods, court, dayOfWeek, slotStart, endTime, slotOverrides, shift),
      pickPromotionForSlot(courtPromotions, slotStart),
    )

    // O intervalo do TURNO da reserva existente (não do horário sendo
    // checado) estende a janela ocupada dela pra frente e pra trás,
    // impedindo que o próximo slot comece colado nela (tempo de limpeza/troca).
    const occupiedBy = existingBookings.find((b) => {
      const buffer = getBufferForTime(shifts, b.startTime)
      return slotStartMin < timeToMinutes(b.endTime) + buffer && slotEndMin > timeToMinutes(b.startTime) - buffer
    })

    if (!occupiedBy) {
      // Check if a rental covers this slot
      const rentedBy = todayRentals.find((r) => {
        try {
          const rSlots: { startTime: string; endTime: string }[] = JSON.parse(r.slots)
          return rSlots.some(
            (rs) => slotStartMin < timeToMinutes(rs.endTime) && slotEndMin > timeToMinutes(rs.startTime),
          )
        } catch {
          return false
        }
      })
      if (rentedBy) {
        return {
          startTime: slotStart,
          endTime,
          available: false,
          ...pricing,
          ...(options.publicMode ? {} : { rental: { clientName: rentedBy.clientName } }),
        }
      }
    }

    return {
      startTime: slotStart,
      endTime,
      available: !occupiedBy,
      ...pricing,
      ...(occupiedBy && !options.publicMode ? {
        booking: {
          id: occupiedBy.id,
          customerName: occupiedBy.customerName,
          customerPhone: occupiedBy.customerPhone,
        },
      } : {}),
    }
  })

  // "Pacotes" fechados (Faixa promocional): dependiam das Faixas de horário,
  // removidas — como `periods` agora é sempre vazio, isto nunca gera pacote
  // nenhum. Mantido (em vez de apagado) só pra não academizar o resto do
  // fluxo (frontend/booking) que ainda sabe lidar com uma lista vazia.
  const packages = periods
    .filter((p) => p.active)
    .filter((p) => p.courtId === null || p.courtId === court.id)
    .filter((p) => p.weekdays.length === 0 || p.weekdays.includes(dayOfWeek))
    .filter((p) =>
      timeToMinutes(p.startTime) >= timeToMinutes(hours.openTime) &&
      closingTimeToMinutes(p.endTime) <= closingTimeToMinutes(hours.closeTime),
    )
    .map((p) => {
      const pkgStartMin = timeToMinutes(p.startTime)
      const pkgEndMin = closingTimeToMinutes(p.endTime)
      const hasBookingConflict = existingBookings.some(
        (b) => pkgStartMin < timeToMinutes(b.endTime) && pkgEndMin > timeToMinutes(b.startTime),
      )
      const hasRentalConflict = todayRentals.some((r) => {
        try {
          const rSlots: { startTime: string; endTime: string }[] = JSON.parse(r.slots)
          return rSlots.some((rs) => pkgStartMin < timeToMinutes(rs.endTime) && pkgEndMin > timeToMinutes(rs.startTime))
        } catch {
          return false
        }
      })
      const pricing = resolveBookingPricing(periods, court, dayOfWeek, p.startTime, p.endTime, undefined, slotOverrides, shifts)
      return {
        id: p.id,
        startTime: p.startTime,
        endTime: p.endTime,
        label: p.label,
        premium: p.premium,
        price: pricing.totalPrice,
        available: !hasBookingConflict && !hasRentalConflict,
      }
    })

  return {
    available: true,
    court: { id: court.id, name: court.name },
    date,
    slotMinutes,
    pricePerSlot: Number(court.pricePerSlot),
    slots: slotsWithStatus,
    packages,
  }
}

// ─── Fotos da quadra ───────────────────────────────────────────────────────
// Guardadas no próprio banco (bytea) porque o deploy não tem disco persistente.
// Só os ids trafegam nas listagens; os bytes saem pela rota pública
// /api/public/court-photos/:id, que o <img> consome direto.

export const MAX_PHOTOS_PER_COURT = 8
export const MAX_PHOTO_BYTES = 3 * 1024 * 1024
const ALLOWED_PHOTO_MIME = ['image/jpeg', 'image/png', 'image/webp']

export async function listCourtPhotos(courtId: string) {
  await getCourt(courtId)
  return prisma.courtPhoto.findMany({
    where: { courtId },
    select: { id: true, mimeType: true, sortOrder: true, createdAt: true },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  })
}

export async function addCourtPhoto(courtId: string, input: { data: string; mimeType: string }) {
  await getCourt(courtId)

  if (!ALLOWED_PHOTO_MIME.includes(input.mimeType)) {
    throw Object.assign(new Error('Formato inválido. Use JPG, PNG ou WEBP'), { statusCode: 400 })
  }

  const buffer = Buffer.from(input.data, 'base64')
  if (buffer.length === 0) {
    throw Object.assign(new Error('Arquivo vazio'), { statusCode: 400 })
  }
  if (buffer.length > MAX_PHOTO_BYTES) {
    throw Object.assign(new Error('Imagem muito grande (máximo 3 MB)'), { statusCode: 400 })
  }

  const count = await prisma.courtPhoto.count({ where: { courtId } })
  if (count >= MAX_PHOTOS_PER_COURT) {
    throw Object.assign(
      new Error(`Limite de ${MAX_PHOTOS_PER_COURT} fotos por quadra atingido`),
      { statusCode: 409 },
    )
  }

  const photo = await prisma.courtPhoto.create({
    data: { courtId, mimeType: input.mimeType, data: buffer, sortOrder: count },
    select: { id: true, mimeType: true, sortOrder: true, createdAt: true },
  })
  return photo
}

export async function deleteCourtPhoto(courtId: string, photoId: string) {
  await getCourt(courtId)
  const deleted = await prisma.courtPhoto.deleteMany({ where: { id: photoId, courtId } })
  if (deleted.count === 0) {
    throw Object.assign(new Error('Foto não encontrada'), { statusCode: 404 })
  }
}

/** Bytes da foto — usada pela rota pública, sem contexto de tenant. */
export async function getCourtPhotoRaw(photoId: string) {
  return prisma.courtPhoto.findUnique({
    where: { id: photoId },
    select: { mimeType: true, data: true },
  })
}
