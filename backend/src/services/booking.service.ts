import { logger } from '../shared/config/logger'
import { serializableTransaction } from '../shared/lib/serializable'
import { prisma } from '../shared/config/database'
import { timesOverlap, timeToMinutes, closingTimeToMinutes } from '../shared/lib/date'
import { getDayHours } from './business-hours.service'
import { resolveBookingPricing, TimePeriodDTO } from './time-period.service'
import { getShiftsForCourt, overlapsRotating, ShiftDTO } from './shift.service'

import { notifyNewBookingEmail } from './email.service'
import { findOrCreateClientByPhone } from './client.service'
import { hasBlockingRentalConflict } from './rental.service'
import { assertPriceEditable, resyncShares, cancelUntouchedOrders, openOrdersForBooking } from './booking-order.service'
import { todayInBrazil } from './rotating.service'
import { getTenantId } from '../shared/config/tenant-context'
import { isPaginationRequested, resolvePagination } from '../shared/http/pagination'
import {
  CreateBookingInput,
  UpdateBookingInput,
  CreatePaymentInput,
  UpdatePaymentInput,
  BookingReportFilters,
} from '../schemas/booking.schema'

// Agendamento normal não pode cair numa faixa rotativa — ali a quadra é da
// sessão rotativa (inscrições pelo link público ou pela agenda).
export function assertNotRotating(shifts: ShiftDTO[], startTime: string, endTime: string) {
  const band = overlapsRotating(shifts, timeToMinutes(startTime), closingTimeToMinutes(endTime))
  if (band) {
    throw Object.assign(
      new Error(`${band.startTime}–${band.endTime} é horário rotativo (${band.name}): adicione participantes na sessão rotativa`),
      { statusCode: 409 },
    )
  }
}

export async function getRecentBookings(tenantId: string | null) {
  const since = new Date()
  since.setHours(since.getHours() - 24)
  return prisma.booking.findMany({
    where: {
      ...(tenantId ? { tenantId } : {}),
      createdAt: { gte: since },
    },
    include: { court: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'desc' },
    take: 20,
  })
}

export async function listBookings(filters: {
  date?: string
  startDate?: string
  endDate?: string
  createdDate?: string
  courtId?: string
  customerName?: string
  customerPhone?: string
  status?: string
  source?: string
  couponCode?: string
  hasCoupon?: 'true' | 'false'
  search?: string
  sort?: 'recent' | 'asc' | 'desc'
  page?: number
  pageSize?: number
}) {
  const where: Record<string, unknown> = {}

  if (filters.startDate && filters.endDate) {
    const start = new Date(filters.startDate + 'T00:00:00')
    const end = new Date(filters.endDate + 'T00:00:00')
    end.setDate(end.getDate() + 1)
    where.date = { gte: start, lt: end }
  } else if (filters.date) {
    const d = new Date(filters.date + 'T00:00:00')
    const next = new Date(d)
    next.setDate(next.getDate() + 1)
    where.date = { gte: d, lt: next }
  }

  if (filters.createdDate) {
    const d = new Date(filters.createdDate + 'T00:00:00')
    const next = new Date(d)
    next.setDate(next.getDate() + 1)
    where.createdAt = { gte: d, lt: next }
  }

  if (filters.courtId) where.courtId = filters.courtId
  if (filters.status) where.status = filters.status
  if (filters.source) where.source = filters.source

  // Cupom específico tem prioridade; senão, "com/sem cupom" (qualquer código).
  if (filters.couponCode) where.couponCode = filters.couponCode
  else if (filters.hasCoupon === 'true') where.couponCode = { not: null }
  else if (filters.hasCoupon === 'false') where.couponCode = null

  // Full-text search across name and phone
  if (filters.search) {
    where.OR = [
      { customerName: { contains: filters.search, mode: 'insensitive' } },
      { customerPhone: { contains: filters.search, mode: 'insensitive' } },
    ]
  } else {
    if (filters.customerName) where.customerName = { contains: filters.customerName, mode: 'insensitive' }
    if (filters.customerPhone) where.customerPhone = { contains: filters.customerPhone, mode: 'insensitive' }
  }

  // Ordenação: 'recent' (padrão) = criado mais recente primeiro;
  // 'asc'/'desc' = pela data do agendamento (crescente/decrescente)
  const orderByMap = {
    recent: [{ createdAt: 'desc' as const }],
    asc: [{ date: 'asc' as const }, { startTime: 'asc' as const }],
    desc: [{ date: 'desc' as const }, { startTime: 'desc' as const }],
  }
  const orderBy = orderByMap[filters.sort ?? 'recent']
  const include = { court: { select: { id: true, name: true } }, payment: true }

  if (!isPaginationRequested(filters)) {
    return prisma.booking.findMany({ where, include, orderBy })
  }

  const { page, pageSize, skip, take } = resolvePagination(filters)
  const [items, total] = await prisma.$transaction([
    prisma.booking.findMany({ where, include, orderBy, skip, take }),
    prisma.booking.count({ where }),
  ])
  return { items, total, page, pageSize }
}

export async function getBooking(id: string) {
  const booking = await prisma.booking.findUnique({
    where: { id },
    include: {
      court: { select: { id: true, name: true, type: true } },
      payment: true,
      // Sessão rotativa: quem está inscrito (vazio nos agendamentos normais).
      participants: { orderBy: { createdAt: 'asc' } },
    },
  })

  if (!booking) {
    throw Object.assign(new Error('Agendamento não encontrado'), { statusCode: 404 })
  }

  return booking
}

export async function createBooking(input: CreateBookingInput) {
  // Vincula o cliente pelo telefone (best-effort): um erro aqui não pode
  // derrubar a criação do agendamento, só segue sem clientId vinculado.
  let clientId: string | null = null
  try {
    clientId = await findOrCreateClientByPhone(getTenantId() ?? null, input.customerPhone, input.customerName)
  } catch (err) {
    logger.error({ err }, '[Booking] Erro ao vincular cliente pelo telefone')
  }

  try {
    const booking = await serializableTransaction(async (tx) => {
      const court = await tx.court.findUnique({ where: { id: input.courtId } })
      if (!court || !court.active) {
        throw Object.assign(new Error('Quadra não encontrada ou inativa'), { statusCode: 404 })
      }

      const bookingDate = new Date(input.date + 'T00:00:00')
      const dayOfWeek = bookingDate.getDay()

      // Horário desta quadra (união dos turnos que ela atende) — "00:00" no
      // fechamento é meia-noite (fim do dia), não o início.
      const hours = await getDayHours(court.tenantId, dayOfWeek, court)
      if (!hours.active) {
        throw Object.assign(new Error('Estabelecimento fechado neste dia'), { statusCode: 400 })
      }
      if (timeToMinutes(input.startTime) < timeToMinutes(hours.openTime) || timeToMinutes(input.endTime) > closingTimeToMinutes(hours.closeTime)) {
        throw Object.assign(new Error('Horário fora do funcionamento do estabelecimento'), { statusCode: 400 })
      }

      // Block bookings that collide with an active fixed rental on this weekday
      // (mensalista com mensalidade vencida sem pagamento libera o horário).
      const dayOfWeekNum = bookingDate.getDay()
      if (await hasBlockingRentalConflict(tx, input.courtId, dayOfWeekNum, input.startTime, input.endTime, bookingDate)) {
        throw Object.assign(new Error('Horário reservado para locação fixa'), { statusCode: 409 })
      }

      const conflicts = await tx.booking.findMany({
        where: {
          courtId: input.courtId,
          date: bookingDate,
          status: { in: ['CONFIRMED', 'COMPLETED'] },
        },
        select: { startTime: true, endTime: true },
      })

      // Aqui o operador está agendando: o intervalo entre reservas do turno só
      // vale pro link público (que esconde o horário colado) — pra quem opera,
      // 19h–20h seguido de 20h–21h é permitido, só sobreposição real conflita.
      const shifts = await getShiftsForCourt(court)
      assertNotRotating(shifts, input.startTime, input.endTime)
      const hasConflict = conflicts.some((b) =>
        timesOverlap(input.startTime, input.endTime, b.startTime, b.endTime),
      )

      if (hasConflict) {
        throw Object.assign(new Error('Horário já está ocupado'), { statusCode: 409 })
      }

      // Etiqueta de horário nobre / turno aplicado — o valor continua vindo do
      // formulário (o operador pode ajustar), só a marcação é do servidor.
      // Faixas de horário foram removidas — só os Turnos.
      const periods: TimePeriodDTO[] = []
      const pricing = resolveBookingPricing(periods, court, dayOfWeek, input.startTime, input.endTime, undefined, undefined, shifts)

      return tx.booking.create({
        data: {
          courtId: input.courtId,
          clientId,
          customerName: input.customerName,
          customerPhone: input.customerPhone ?? '',
          customerEmail: input.customerEmail || null,
          date: bookingDate,
          startTime: input.startTime,
          endTime: input.endTime,
          totalPrice: input.totalPrice,
          premium: pricing.premium,
          periodLabel: pricing.periodLabel,
          notes: input.notes,
          source: 'MANUAL',
        },
        include: { court: { select: { id: true, name: true } } },
      })
    })

    // Notificação por e-mail (cliente + dono) — best-effort, não bloqueia.
    void notifyNewBookingEmail({
      tenantId: booking.tenantId,
      customerName: booking.customerName,
      customerEmail: booking.customerEmail,
      courtName: booking.court.name,
      date: booking.date,
      startTime: booking.startTime,
      endTime: booking.endTime,
      totalPrice: Number(booking.totalPrice),
    })

    return booking
  } catch (err: unknown) {
    const e = err as { code?: string; statusCode?: number }
    if (e.code === 'P2034') {
      throw Object.assign(new Error('Horário já está ocupado'), { statusCode: 409 })
    }
    throw err
  }
}

export async function updateBooking(
  id: string,
  input: UpdateBookingInput,
  // transferBooking move só a quadra de uma ocorrência de mensalista, mantendo o cadastro dele.
  opts: { allowRentalCourtMove?: boolean } = {},
) {
  const existing = await getBooking(id)

  // Ocorrência de mensalista: quadra/data/horário/valor vêm do cadastro do mensalista.
  if (
    existing.source === 'RENTAL' && existing.rentalId &&
    ((input.courtId !== undefined && !opts.allowRentalCourtMove) || input.date !== undefined || input.startTime !== undefined ||
      input.endTime !== undefined || input.totalPrice !== undefined)
  ) {
    throw Object.assign(
      new Error('Este agendamento vem de um mensalista: altere no cadastro do mensalista ou cancele só esta data'),
      { statusCode: 409 },
    )
  }

  // Valor da quadra já lançado numa comanda não muda por aqui.
  const priceChanged = input.totalPrice !== undefined && Number(input.totalPrice) !== Number(existing.totalPrice)
  if (priceChanged && !existing.rotating) assertPriceEditable(existing)

  try {
    const updated = await serializableTransaction(async (tx) => {
      let premiumUpdate: { premium: boolean; periodLabel: string | null } | undefined
      if (input.startTime !== undefined || input.endTime !== undefined || input.courtId !== undefined || input.date !== undefined) {
        const courtId = input.courtId ?? existing.courtId
        const dateStr = input.date ?? existing.date.toISOString().slice(0, 10)
        const startTime = input.startTime ?? existing.startTime
        const endTime = input.endTime ?? existing.endTime
        const bookingDate = new Date(dateStr + 'T00:00:00')
        const dayOfWeek = bookingDate.getDay()

        const court = await tx.court.findUnique({ where: { id: courtId } })
        if (input.courtId !== undefined && (!court || !court.active)) {
          throw Object.assign(new Error('Quadra não encontrada ou inativa'), { statusCode: 404 })
        }

        let shifts: Awaited<ReturnType<typeof getShiftsForCourt>> = []
        if (court) {
          const hours = await getDayHours(court.tenantId, dayOfWeek, court)
          if (!hours.active) {
            throw Object.assign(new Error('Estabelecimento fechado neste dia'), { statusCode: 400 })
          }
          if (timeToMinutes(startTime) < timeToMinutes(hours.openTime) || timeToMinutes(endTime) > closingTimeToMinutes(hours.closeTime)) {
            throw Object.assign(new Error('Horário fora do funcionamento do estabelecimento'), { statusCode: 400 })
          }
          shifts = await getShiftsForCourt(court)
          if (!existing.rotating) assertNotRotating(shifts, startTime, endTime)
        }

        // Check conflict with active fixed rentals (same as createBooking)
        if (await hasBlockingRentalConflict(tx, courtId, dayOfWeek, startTime, endTime, bookingDate))
          throw Object.assign(new Error('Horário reservado para locação fixa'), { statusCode: 409 })

        const conflicts = await tx.booking.findMany({
          where: {
            id: { not: id },
            courtId,
            date: bookingDate,
            status: { in: ['CONFIRMED', 'COMPLETED'] },
          },
          select: { startTime: true, endTime: true },
        })

        // O intervalo do TURNO de cada reserva existente estende a janela
        // ocupada dela (não o do novo horário sendo checado).
        if (conflicts.some((b) => timesOverlap(startTime, endTime, b.startTime, b.endTime)))
          throw Object.assign(new Error('Horário já está ocupado'), { statusCode: 409 })

        // Mudou quadra/data/horário: a marcação de horário nobre é recalculada
        // para o novo turno. Faixas de horário foram removidas.
        if (court) {
          const periods: TimePeriodDTO[] = []
          const pricing = resolveBookingPricing(periods, court, dayOfWeek, startTime, endTime, undefined, undefined, shifts)
          premiumUpdate = { premium: pricing.premium, periodLabel: pricing.periodLabel }
        }
      }

      return tx.booking.update({ where: { id }, data: { ...input, ...premiumUpdate } })
    })
    if (priceChanged && !existing.rotating) await resyncShares(id)
    return updated
  } catch (err: unknown) {
    const e = err as { code?: string; statusCode?: number }
    if (e.code === 'P2034') {
      throw Object.assign(new Error('Horário já está ocupado'), { statusCode: 409 })
    }
    throw err
  }
}

// Transfere o agendamento para outra quadra, mantendo data, horário e cliente.
// Reaproveita as validações do updateBooking (quadra ativa, horário de
// funcionamento da quadra de destino, locação fixa e conflito de horário).
export async function transferBooking(id: string, courtId: string) {
  const existing = await getBooking(id)

  if (existing.status !== 'CONFIRMED') {
    throw Object.assign(
      new Error('Só é possível transferir agendamentos confirmados'),
      { statusCode: 409 },
    )
  }
  if (existing.courtId === courtId) {
    throw Object.assign(new Error('O agendamento já está nesta quadra'), { statusCode: 400 })
  }

  await updateBooking(id, { courtId }, { allowRentalCourtMove: true })
  return getBooking(id)
}

export const VALID_STATUS_TRANSITIONS: Record<string, string[]> = {
  CONFIRMED: ['COMPLETED', 'CANCELLED', 'NO_SHOW'],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: ['CONFIRMED'],
}

export async function updateBookingStatus(id: string, status: string) {
  const booking = await getBooking(id)
  const allowed = VALID_STATUS_TRANSITIONS[booking.status] ?? []
  if (!allowed.includes(status)) {
    throw Object.assign(
      new Error(`Transição inválida: ${booking.status} → ${status}`),
      { statusCode: 400 },
    )
  }

  try {
    const updated = await serializableTransaction(async (tx) => {
      // Reactivating a booking (e.g. NO_SHOW → CONFIRMED) must recheck for
      // conflicts, since the slot may have been taken while it was inactive.
      if (status === 'CONFIRMED') {
        const conflicts = await tx.booking.findMany({
          where: {
            id: { not: id },
            courtId: booking.courtId,
            date: booking.date,
            status: { in: ['CONFIRMED', 'COMPLETED'] },
          },
          select: { startTime: true, endTime: true },
        })
        if (conflicts.some((b) => timesOverlap(booking.startTime, booking.endTime, b.startTime, b.endTime))) {
          throw Object.assign(new Error('Horário já está ocupado'), { statusCode: 409 })
        }
      }
      return tx.booking.update({ where: { id }, data: { status: status as never } })
    })
    // Cancelou / não compareceu: some a comanda sem consumo. Reativou no próprio
    // dia: a comanda volta a ser gerada agora (nos outros dias, o agendador cuida).
    if (status === 'CANCELLED' || status === 'NO_SHOW') await cancelUntouchedOrders(id)
    else if (status === 'CONFIRMED' && booking.date.toISOString().slice(0, 10) === todayInBrazil()) await openOrdersForBooking(id)
    return updated
  } catch (err: unknown) {
    const e = err as { code?: string; statusCode?: number }
    if (e.code === 'P2034') {
      throw Object.assign(new Error('Horário já está ocupado'), { statusCode: 409 })
    }
    throw err
  }
}

export async function createPayment(bookingId: string, input: CreatePaymentInput) {
  const booking = await getBooking(bookingId)

  if (booking.source === 'RENTAL') {
    throw Object.assign(
      new Error('Agendamento de mensalista: o pagamento é registrado na mensalidade (Mensalistas)'),
      { statusCode: 409 },
    )
  }

  if (booking.payment) {
    throw Object.assign(new Error('Pagamento já registrado para este agendamento'), { statusCode: 409 })
  }

  if (booking.orderId || booking.participants.length > 0) {
    throw Object.assign(
      new Error('O valor da quadra é cobrado na comanda: registre o recebimento lá'),
      { statusCode: 409 },
    )
  }

  return prisma.payment.create({
    data: {
      bookingId,
      amount: input.amount,
      method: input.method,
      paidAt: input.paidAt ? new Date(input.paidAt) : null,
      status: input.paidAt ? 'PAID' : 'PENDING',
      notes: input.notes,
    },
  })
}

// Relatório de agendamentos — filtros de valor/busca/origem valem tanto para
// o período selecionado quanto para as janelas fixas (últimos 30 dias / total
// histórico), mas as janelas fixas ignoram o filtro de período em si.
export async function getBookingStats(filters: BookingReportFilters) {
  const nonDateWhere: Record<string, unknown> = { status: { not: 'CANCELLED' } }
  if (filters.minValue !== undefined || filters.maxValue !== undefined) {
    nonDateWhere.totalPrice = {
      ...(filters.minValue !== undefined ? { gte: filters.minValue } : {}),
      ...(filters.maxValue !== undefined ? { lte: filters.maxValue } : {}),
    }
  }
  if (filters.source) nonDateWhere.source = filters.source
  if (filters.search) {
    nonDateWhere.OR = [
      { customerName: { contains: filters.search, mode: 'insensitive' } },
      { customerPhone: { contains: filters.search, mode: 'insensitive' } },
    ]
  }

  // Período selecionado (padrão: últimos 30 dias, pra sempre ter uma janela concreta).
  const endDate = filters.endDate ? new Date(filters.endDate + 'T23:59:59') : new Date(new Date().toISOString().slice(0, 10) + 'T23:59:59')
  const startDate = filters.startDate
    ? new Date(filters.startDate + 'T00:00:00')
    : (() => { const d = new Date(endDate); d.setDate(d.getDate() - 29); d.setHours(0, 0, 0, 0); return d })()

  const filteredWhere = { ...nonDateWhere, date: { gte: startDate, lte: endDate } }
  const filtered = await prisma.booking.findMany({ where: filteredWhere, select: { totalPrice: true } })

  const totalFiltered = filtered.length
  const totalValue = filtered.reduce((s, b) => s + Number(b.totalPrice), 0)
  const days = Math.max(1, Math.round((endDate.getTime() - startDate.getTime()) / 86400000) + 1)
  const avgPerDay = totalFiltered / days
  const avgPerWeek = avgPerDay * 7

  // Janela fixa de 30 dias (independe do filtro de período, mas herda os demais filtros).
  const last30End = new Date()
  const last30Start = new Date(last30End)
  last30Start.setDate(last30Start.getDate() - 29)
  last30Start.setHours(0, 0, 0, 0)
  const last30Where = { ...nonDateWhere, date: { gte: last30Start, lte: last30End } }

  const [last30Count, topClientLast30Raw, rankingRaw] = await Promise.all([
    prisma.booking.count({ where: last30Where }),
    prisma.booking.groupBy({
      by: ['customerName'],
      where: last30Where,
      _count: { id: true },
      _sum: { totalPrice: true },
      orderBy: { _count: { id: 'desc' } },
      take: 1,
    }),
    prisma.booking.groupBy({
      by: ['customerName'],
      where: nonDateWhere,
      _count: { id: true },
      _sum: { totalPrice: true },
      orderBy: { _count: { id: 'desc' } },
      take: 10,
    }),
  ])

  const topClientLast30Days = topClientLast30Raw[0]
    ? { name: topClientLast30Raw[0].customerName, count: topClientLast30Raw[0]._count.id, total: Number(topClientLast30Raw[0]._sum.totalPrice ?? 0) }
    : null

  const ranking = rankingRaw.map((r) => ({
    name: r.customerName,
    count: r._count.id,
    total: Number(r._sum.totalPrice ?? 0),
  }))

  return {
    period: { startDate: startDate.toISOString().slice(0, 10), endDate: endDate.toISOString().slice(0, 10) },
    totalFiltered,
    totalValue,
    avgPerDay,
    avgPerWeek,
    avgLast30Days: last30Count / 30,
    topClientLast30Days,
    ranking,
    searchResult: filters.search ? { count: totalFiltered, total: totalValue } : null,
  }
}

export async function updatePayment(bookingId: string, input: UpdatePaymentInput) {
  const booking = await getBooking(bookingId)

  if (!booking.payment) {
    throw Object.assign(new Error('Pagamento não encontrado'), { statusCode: 404 })
  }

  return prisma.payment.update({
    where: { bookingId },
    data: {
      status: input.status,
      paidAt: input.paidAt ? new Date(input.paidAt) : undefined,
      notes: input.notes,
    },
  })
}

// Exclusão definitiva (restrita a admins na rota) — remove o Payment vinculado
// primeiro porque ele tem FK obrigatória para Booking.
export async function deleteBooking(id: string) {
  const booking = await getBooking(id)
  // Excluir uma ocorrência viva faria a agenda recriá-la; cancelar mantém o histórico.
  if (booking.source === 'RENTAL' && booking.rentalId) {
    throw Object.assign(
      new Error('Agendamento de mensalista não pode ser excluído: cancele esta data ou ajuste o mensalista'),
      { statusCode: 409 },
    )
  }
  await cancelUntouchedOrders(id)
  return prisma.$transaction(async (tx) => {
    await tx.payment.deleteMany({ where: { bookingId: id } })
    await tx.booking.delete({ where: { id } })
  })
}
