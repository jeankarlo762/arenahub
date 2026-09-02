import { prisma, Db } from '../config/database'
import { CreateCourtInput, UpdateCourtInput, UpdateScheduleInput } from '../schemas/court.schema'
import { generateSlots, timeToMinutes } from '../utils/date'
import { getDayHours } from './business-hours.service'
import { getActivePeriods, resolveSlotPricing } from './time-period.service'
import { getCourtSlotPriceMap } from './court-slot-price.service'
import {
  listCourtDiscountPromotions,
  pickPromotionForSlot,
  applyPromotionToSlotPrice,
} from './marketing.service'
import { isPaginationRequested, resolvePagination } from '../utils/pagination'

export async function listCourts(filters: { active?: string; type?: string; page?: number; pageSize?: number }) {
  const where: Record<string, unknown> = {}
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

export async function getCourt(id: string) {
  const court = await prisma.court.findUnique({
    where: { id },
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

// Exclusão permanente — só é permitida quando a quadra nunca teve nenhum
// agendamento, locação ou torneio registrado (em qualquer status). Sem essa
// checagem, o comportamento padrão do Prisma pra FK opcional (SetNull)
// desvincularia silenciosamente esse histórico da quadra em vez de recusar
// a exclusão — o pedido explícito é nunca "influenciar outras atividades".
// Quadras com histórico só podem ser desativadas (deactivateCourt acima).
export async function deleteCourt(id: string) {
  await getCourt(id)

  const [bookingCount, rentalCount, tournamentCount] = await Promise.all([
    prisma.booking.count({ where: { courtId: id } }),
    prisma.rental.count({ where: { courtId: id } }),
    prisma.tournament.count({ where: { courtId: id } }),
  ])

  if (bookingCount > 0 || rentalCount > 0 || tournamentCount > 0) {
    const parts: string[] = []
    if (bookingCount > 0) parts.push(`${bookingCount} agendamento(s)`)
    if (rentalCount > 0) parts.push(`${rentalCount} locação(ões)`)
    if (tournamentCount > 0) parts.push(`${tournamentCount} torneio(s)`)
    throw Object.assign(
      new Error(`Esta quadra tem ${parts.join(', ')} registrado(s) e não pode ser excluída — desative-a em vez disso.`),
      { statusCode: 409 },
    )
  }

  return prisma.$transaction(async (tx) => {
    // Configuração exclusiva desta quadra, sem significado próprio sem ela
    // (diferente do que foi checado acima) — apaga junto. CourtSlotPrice,
    // CourtPhoto e PromotionItem já cascateiam via schema (onDelete: Cascade).
    await tx.schedule.deleteMany({ where: { courtId: id } })
    await tx.timePeriod.deleteMany({ where: { courtId: id } })
    return tx.court.delete({ where: { id } })
  })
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
    prisma.court.findMany({ select: { id: true } }),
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

  // Faixas configuradas pela arena (horário nobre, valor próprio, promoção).
  const periods = await getActivePeriods(court.tenantId)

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

  // Mensalista com a mensalidade do período vencida (releasedAt setado pelo
  // agendador de cobrança) libera o horário pra reserva avulsa nessa data —
  // ver rental-billing.service.ts. Um mensalista em dia nunca cai aqui.
  const releasedRentalIds = new Set<string>()
  if (todayRentalsAll.length > 0) {
    const releasedPayments = await prisma.rentalPayment.findMany({
      where: {
        rentalId: { in: todayRentalsAll.map((r) => r.id) },
        status: 'PENDING',
        releasedAt: { not: null },
        periodStart: { lte: dateObj2 },
        periodEnd: { gte: dateObj2 },
      },
      select: { rentalId: true },
    })
    for (const rp of releasedPayments) releasedRentalIds.add(rp.rentalId)
  }
  const todayRentals = todayRentalsAll.filter((r) => !releasedRentalIds.has(r.id))

  const slotsWithStatus = allSlots.map((slotStart) => {
    const slotStartMin = timeToMinutes(slotStart)
    const slotEndMin = slotStartMin + slotMinutes
    const endTime = `${String(Math.floor(slotEndMin / 60)).padStart(2, '0')}:${String(slotEndMin % 60).padStart(2, '0')}`

    // Faixa da arena + promoção do Marketing (a promoção só entra se for mais barata).
    const pricing = applyPromotionToSlotPrice(
      resolveSlotPricing(periods, court, dayOfWeek, slotStart, endTime, slotOverrides),
      pickPromotionForSlot(courtPromotions, slotStart),
    )

    const occupiedBy = existingBookings.find(
      (b) => slotStartMin < timeToMinutes(b.endTime) && slotEndMin > timeToMinutes(b.startTime),
    )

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
          rental: { clientName: rentedBy.clientName },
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

  return {
    available: true,
    court: { id: court.id, name: court.name },
    date,
    slotMinutes,
    pricePerSlot: Number(court.pricePerSlot),
    slots: slotsWithStatus,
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
