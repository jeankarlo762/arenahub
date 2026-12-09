import { prisma, Db } from '../shared/config/database'
import { CreateCourtInput, UpdateCourtInput, UpdateScheduleInput } from '../schemas/court.schema'
import { generateSlots, timeToMinutes, closingTimeToMinutes, minutesToTime } from '../shared/lib/date'
import { slotsForWeekday } from '../utils/rental-schedule'
import { getDayHours } from './business-hours.service'
import { getBookingDuration } from './establishment.service'
import { getTenantId } from '../shared/config/tenant-context'
import { resolveSlotPricing, resolveBookingPricing, TimePeriodDTO } from './time-period.service'
import { getFeatureFlags } from './feature-flags.service'
import { getCourtSlotPriceMap } from './court-slot-price.service'
import { getShiftsForCourt, findShiftForTime, getBufferForTime, generateShiftSlots, overlapsRotating, rotatingSessions } from './shift.service'
import {
  listCourtDiscountPromotions,
  pickPromotionForSlot,
  applyPromotionToSlotPrice,
} from './marketing.service'
import { isPaginationRequested, resolvePagination } from '../shared/http/pagination'
import { listActiveHolds } from '../modules/pix'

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

// Duração única da arena (Configurações → Estabelecimento): quadra nova nasce com ela e a duração
// enviada por quadra é ignorada enquanto ela estiver definida.
export async function createCourt(data: CreateCourtInput, client: Db = prisma) {
  const duration = await getBookingDuration((data as unknown as { tenantId?: string | null }).tenantId ?? getTenantId())
  return client.court.create({ data: duration ? { ...data, slotMinutes: duration } : data })
}

export async function updateCourt(id: string, data: UpdateCourtInput) {
  const court = await getCourt(id)
  const duration = await getBookingDuration(court.tenantId)
  return prisma.court.update({ where: { id }, data: duration ? { ...data, slotMinutes: duration } : data })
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

// Grade de horários de uma quadra num dia da semana: a mesma que a agenda e o
// link público mostram (duração/passo da quadra, turnos, faixa rotativa e
// horário de funcionamento). `allSlots` vem vazio com a quadra fechada.
export async function getCourtDayGrid(court: Awaited<ReturnType<typeof getCourt>>, dayOfWeek: number) {
  // Horário desta quadra — a união dos turnos que ela atende
  // (Court.enabledShiftKeys; "[]" = todos os turnos ativos do tenant).
  const hours = await getDayHours(court.tenantId, dayOfWeek, court)
  const shifts = await getShiftsForCourt(court)
  const slotMinutes = court.slotMinutes
  // Passo entre os horários mostrados — pode ser menor que a duração da
  // reserva (ex.: de 30 em 30 min, cada reserva ocupando 1h).
  const slotInterval = court.slotInterval ?? slotMinutes
  if (!hours.active) return { hours, shifts, slotMinutes, slotInterval, allSlots: [] as string[] }

  const openMin = timeToMinutes(hours.openTime)
  const closeMin = closingTimeToMinutes(hours.closeTime)
  const withinOpening = (startMin: number, endMin: number) => startMin >= openMin && endMin <= closeMin

  // `hours` é a união dos turnos ativos — se eles não forem contíguos, o
  // intervalo cobre o buraco entre os dois; filtra pra só sobrar horário que
  // cai de fato dentro de algum turno ativo. Faixa rotativa vira uma sessão
  // só (montada à parte) — nenhum horário normal pode invadi-la.
  const allSlots = (shifts.some((s) => s.intervalMinutes || s.rotating)
    ? generateShiftSlots(shifts, hours.closeTime, slotMinutes, slotInterval)
    : generateSlots(hours.openTime, hours.closeTime, slotInterval, slotMinutes)
        .filter((slotStart) => findShiftForTime(shifts, slotStart) !== null)
  ).filter((slotStart) => !overlapsRotating(shifts, timeToMinutes(slotStart), timeToMinutes(slotStart) + slotMinutes))
    .filter((slotStart) => withinOpening(timeToMinutes(slotStart), timeToMinutes(slotStart) + slotMinutes))

  return { hours, shifts, slotMinutes, slotInterval, allSlots }
}

export async function getCourtAvailability(courtId: string, date: string, options: { publicMode?: boolean } = {}) {
  const court = await getCourt(courtId)

  const dateObj = new Date(date + 'T00:00:00')
  const dayOfWeek = dateObj.getDay()

  const grid = await getCourtDayGrid(court, dayOfWeek)
  if (!grid.hours.active) {
    return { available: false, reason: 'Estabelecimento fechado neste dia', slots: [] }
  }
  const { hours, shifts, slotMinutes, slotInterval, allSlots } = grid
  const openMin = timeToMinutes(hours.openTime)
  const closeMin = closingTimeToMinutes(hours.closeTime)
  const withinOpening = (startMin: number, endMin: number) => startMin >= openMin && endMin <= closeMin

  // Faixas de horário foram removidas — preço/promoção agora só vêm dos
  // Turnos (acima). `periods` fica vazio pra não quebrar as assinaturas de
  // resolveSlotPricing/resolveBookingPricing, que continuam aceitando-o.
  const periods: TimePeriodDTO[] = []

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
    select: {
      id: true, startTime: true, endTime: true, customerName: true, customerPhone: true, rotating: true,
      _count: { select: { participants: true } },
    },
  })

  // Link público: horário seguro por quem está pagando o Pix agora (checkout com prazo) aparece
  // ocupado. No painel não entra — lá só conta reserva de verdade.
  if (options.publicMode) {
    const holds = await listActiveHolds(prisma, courtId, new Date(date + 'T00:00:00'))
    holds.forEach((h, i) => existingBookings.push({
      id: `checkout-${i}`, startTime: h.startTime, endTime: h.endTime,
      customerName: '', customerPhone: '', rotating: false, _count: { participants: 0 },
    }))
  }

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

  // Datas do mensalista canceladas na agenda (ex.: feriado) voltam a ficar livres.
  const releasedRentalSlots = new Set(
    (
      await prisma.booking.findMany({
        where: { courtId, date: dateObj2, status: 'CANCELLED', rentalId: { not: null } },
        select: { rentalId: true, startTime: true },
      })
    ).map((b) => `${b.rentalId}|${b.startTime}`),
  )

  // Quem ocupa um intervalo [startMin, endMin): reserva (com o tempo de
  // limpeza da faixa DELA) ou mensalista.
  const bookingOverlap = (startMin: number, endMin: number) =>
    existingBookings.find((b) => {
      const buffer = getBufferForTime(shifts, b.startTime)
      return startMin < timeToMinutes(b.endTime) + buffer && endMin > timeToMinutes(b.startTime) - buffer
    })
  const rentalOverlap = (startMin: number, endMin: number) =>
    todayRentals.find((r) => {
      try {
        const rSlots: { startTime: string; endTime: string; weekdays?: number[] }[] = JSON.parse(r.slots)
        return slotsForWeekday(JSON.parse(r.weekdays), rSlots, dayOfWeek2).some(
          (rs) =>
            !releasedRentalSlots.has(`${r.id}|${rs.startTime}`) &&
            startMin < timeToMinutes(rs.endTime) && endMin > timeToMinutes(rs.startTime),
        )
      } catch {
        return false
      }
    })

  // Adicionais de horário (opção "Exibir adicionais de horários no link
  // público"): a partir do fim de um horário livre, quanto dá pra estender —
  // no intervalo da faixa (ex.: +30 min, +1h), até 4 passos, sem invadir
  // outra reserva, mensalista, faixa rotativa ou o fechamento — e o valor
  // exato de cada extensão (cobrança proporcional, igual à da reserva).
  const { public_link_addons: addonsEnabled } = await getFeatureFlags(court.tenantId)
  const dayCloseMin = closingTimeToMinutes(hours.closeTime)
  const addonsFor = (slotStart: string, slotPrice: number) => {
    if (!addonsEnabled) return undefined
    const shift = findShiftForTime(shifts, slotStart)
    const step = shift?.intervalMinutes ?? slotInterval
    if (!step || step <= 0 || step >= slotMinutes) return undefined
    const startMin = timeToMinutes(slotStart)
    const baseEnd = startMin + slotMinutes
    const addons: { minutes: number; price: number }[] = []
    for (let k = 1; k <= 4; k++) {
      const extEnd = baseEnd + k * step
      if (extEnd > dayCloseMin || extEnd >= 1440) break
      if (overlapsRotating(shifts, baseEnd, extEnd)) break
      if (bookingOverlap(startMin, extEnd) || rentalOverlap(startMin, extEnd)) break
      const total = resolveBookingPricing(
        periods, court, dayOfWeek, slotStart, minutesToTime(extEnd),
        (p, at) => applyPromotionToSlotPrice(p, pickPromotionForSlot(courtPromotions, at)),
        slotOverrides, shifts,
      ).totalPrice
      addons.push({ minutes: k * step, price: Math.round((total - slotPrice) * 100) / 100 })
    }
    return addons.length > 0 ? addons : undefined
  }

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
    const occupiedBy = bookingOverlap(slotStartMin, slotEndMin)

    if (!occupiedBy) {
      // Check if a rental covers this slot
      const rentedBy = rentalOverlap(slotStartMin, slotEndMin)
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
      ...(!occupiedBy ? { addons: addonsFor(slotStart, pricing.price) } : {}),
      ...(occupiedBy && !options.publicMode ? {
        booking: {
          id: occupiedBy.id,
          customerName: occupiedBy.customerName,
          customerPhone: occupiedBy.customerPhone,
        },
      } : {}),
    }
  })

  // Sessões rotativas: a faixa inteira é um horário só, com valor por pessoa
  // e vagas. Lotou (participantes = limite) → Esgotado.
  const rotatingSlots = rotatingSessions(shifts)
    .filter((band) => withinOpening(timeToMinutes(band.startTime), closingTimeToMinutes(band.endTime)))
    .map((band) => {
    const startMin = timeToMinutes(band.startTime)
    const endMin = closingTimeToMinutes(band.endTime)
    const session = existingBookings.find((b) => b.rotating && b.startTime === band.startTime)
    const blockedBy = existingBookings.find(
      (b) => !b.rotating && timeToMinutes(b.startTime) < endMin && closingTimeToMinutes(b.endTime) > startMin,
    )
    const taken = session?._count.participants ?? 0
    const spotsLeft = band.capacity === null ? null : Math.max(0, band.capacity - taken)
    const price = band.price ?? Number(court.pricePerSlot ?? 0)
    return {
      startTime: band.startTime,
      endTime: band.endTime,
      available: !blockedBy && (spotsLeft === null || spotsLeft > 0),
      price,
      basePrice: price,
      premium: band.premium,
      promo: false,
      promoLabel: null,
      periodLabel: band.name,
      periodId: null,
      shiftKey: band.key,
      shiftName: band.name,
      shiftPromoPrice: null,
      shiftPromoLabel: null,
      rotating: true,
      capacity: band.capacity,
      participants: taken,
      spotsLeft,
      ...(!options.publicMode && session ? { booking: { id: session.id, customerName: session.customerName, customerPhone: session.customerPhone } } : {}),
    }
  })

  return {
    available: true,
    court: { id: court.id, name: court.name },
    date,
    slotMinutes,
    pricePerSlot: Number(court.pricePerSlot),
    slots: [...slotsWithStatus, ...rotatingSlots].sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime)),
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
