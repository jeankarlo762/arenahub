import { prisma, Db } from '../config/database'
import { CreateRentalInput, UpdateRentalInput } from '../schemas/rental.schema'
import { timesOverlap, timeToMinutes, closingTimeToMinutes } from '../utils/date'
import { getDayHours } from './business-hours.service'
import { getShiftsForCourt, overlapsRotating } from './shift.service'
import { slotsForWeekday, dayRevenue, normalizeRentalSlots } from '../utils/rental-schedule'
import { syncRentalBookings, removeFutureRentalBookings } from './rental-booking.service'
import { isPaginationRequested, resolvePagination } from '../utils/pagination'

export async function listRentals(filters: {
  courtId?: string
  clientId?: string
  active?: string
  date?: string
  page?: number
  pageSize?: number
}) {
  const where: Record<string, unknown> = {}
  if (filters.courtId) where.courtId = filters.courtId
  if (filters.clientId) where.clientId = filters.clientId
  if (filters.active !== undefined) where.active = filters.active === 'true'

  if (filters.date) {
    const d = new Date(filters.date + 'T00:00:00')
    where.startDate = { lte: d }
    where.OR = [{ endDate: null }, { endDate: { gte: d } }]
  }

  const include = {
    court: { select: { id: true, name: true } },
    client: { select: { id: true, firstName: true, lastName: true } },
  }
  const orderBy = { createdAt: 'desc' as const }

  if (!isPaginationRequested(filters)) {
    return prisma.rental.findMany({ where, include, orderBy })
  }

  const { page, pageSize, skip, take } = resolvePagination(filters)
  const [items, total] = await prisma.$transaction([
    prisma.rental.findMany({ where, include, orderBy, skip, take }),
    prisma.rental.count({ where }),
  ])
  return { items, total, page, pageSize }
}

export async function getRental(id: string) {
  const rental = await prisma.rental.findUnique({
    where: { id },
    include: {
      court: { select: { id: true, name: true } },
      client: { select: { id: true, firstName: true, lastName: true } },
    },
  })
  if (!rental) throw Object.assign(new Error('Locação não encontrada'), { statusCode: 404 })
  return rental
}

function countWeekdayOccurrences(weekday: number, start: Date, end: Date): number {
  let count = 0
  const cur = new Date(start)
  while (cur <= end) {
    if (cur.getDay() === weekday) count++
    cur.setDate(cur.getDate() + 1)
  }
  return count
}

export interface RentalPaymentInput {
  weekdays: number[]
  slots: { price: number; weekdays?: number[] }[]
  startDate: string
  endDate?: string
  paymentDay?: number | null
  paymentFrequency?: string | null
}

export interface PlannedRentalPayment {
  dueDate: Date
  amount: number
  periodStart: Date
  periodEnd: Date
}

// Cobranças que o cadastro do mensalista gera (uma por mês, ou uma por dia de
// uso no plano diário). A soma dos valores bate com o "Valor total" do
// cadastro (ocorrências × valor do horário) — é o que alimenta o Financeiro.
export function computeRentalPayments(input: RentalPaymentInput): PlannedRentalPayment[] {
  if (input.weekdays.length === 0) return []

  const startDate = new Date(input.startDate + 'T00:00:00')
  const endDate = input.endDate
    ? new Date(input.endDate + 'T00:00:00')
    : new Date(startDate.getFullYear() + 1, startDate.getMonth(), startDate.getDate())

  const frequency = input.paymentFrequency ?? 'MONTHLY'
  // periodStart/periodEnd: intervalo de ocorrências que aquela cobrança
  // protege — usado pelo agendador de liberação automática (mensalista
  // público) pra saber se a próxima ocorrência ainda está coberta por uma
  // cobrança paga.
  const payments: PlannedRentalPayment[] = []

  if (frequency === 'DAILY') {
    const cur = new Date(startDate)
    while (cur <= endDate) {
      if (slotsForWeekday(input.weekdays, input.slots, cur.getDay()).length > 0) {
        payments.push({ dueDate: new Date(cur), amount: dayRevenue(input.weekdays, input.slots, cur.getDay()), periodStart: new Date(cur), periodEnd: new Date(cur) })
      }
      cur.setDate(cur.getDate() + 1)
    }
  } else {
    // MONTHLY — uma cobrança por mês do calendário
    const cur = new Date(startDate.getFullYear(), startDate.getMonth(), 1)
    while (cur <= endDate) {
      const monthEnd = new Date(cur.getFullYear(), cur.getMonth() + 1, 0)
      const effectiveStart = cur > startDate ? cur : startDate
      const effectiveEnd = monthEnd < endDate ? monthEnd : endDate

      let monthAmount = 0
      for (const wd of input.weekdays) {
        monthAmount += countWeekdayOccurrences(wd, effectiveStart, effectiveEnd) * dayRevenue(input.weekdays, input.slots, wd)
      }

      const dueDay = input.paymentDay ?? 1
      const cappedDay = Math.min(dueDay, monthEnd.getDate())
      let dueDate = new Date(cur.getFullYear(), cur.getMonth(), cappedDay)

      // Primeiro mês parcial: se o dia de pagamento já passou antes do início,
      // a cobrança vence no próprio dia de início — antes ela era descartada e
      // o mês inicial nunca entrava no Financeiro.
      if (dueDate < startDate) dueDate = new Date(startDate)

      payments.push({ dueDate, amount: monthAmount, periodStart: effectiveStart, periodEnd: effectiveEnd })

      cur.setMonth(cur.getMonth() + 1)
    }
  }

  return payments
}

async function generateRentalPayments(rentalId: string, input: RentalPaymentInput, db: Db = prisma) {
  const payments = computeRentalPayments(input)
  if (payments.length > 0) {
    await db.rentalPayment.createMany({
      data: payments.map((p) => ({
        rentalId,
        dueDate: p.dueDate,
        amount: p.amount,
        status: 'PENDING',
        periodStart: p.periodStart,
        periodEnd: p.periodEnd,
      })),
    })
  }
}

// Reservas avulsas (agendamento interno) usam isto pra saber se um horário
// está bloqueado por um mensalista ativo naquele dia/faixa.
export async function hasBlockingRentalConflict(
  db: Db,
  courtId: string,
  dayOfWeek: number,
  startTime: string,
  endTime: string,
  date: Date,
): Promise<boolean> {
  const rentals = await db.rental.findMany({
    where: {
      courtId,
      active: true,
      startDate: { lte: date },
      OR: [{ endDate: null }, { endDate: { gte: date } }],
    },
    select: { id: true, weekdays: true, slots: true },
  })

  // Datas do mensalista canceladas na agenda (ex.: feriado) ficam livres pra outros clientes.
  const released = await db.booking.findMany({
    where: { courtId, date, status: 'CANCELLED', rentalId: { not: null } },
    select: { rentalId: true, startTime: true },
  })
  const releasedKeys = new Set(released.map((b) => `${b.rentalId}|${b.startTime}`))

  return rentals.some((r) => {
    let wds: number[] = []
    let rSlots: { startTime: string; endTime: string; weekdays?: number[] }[] = []
    try {
      wds = JSON.parse(r.weekdays)
      rSlots = JSON.parse(r.slots)
    } catch {
      return false
    }
    return slotsForWeekday(wds, rSlots, dayOfWeek).some(
      (rs) => !releasedKeys.has(`${r.id}|${rs.startTime}`) && timesOverlap(startTime, endTime, rs.startTime, rs.endTime),
    )
  })
}

async function assertNoRentalConflict(
  courtId: string,
  weekdays: number[],
  slots: { startTime: string; endTime: string; weekdays?: number[] }[],
  excludeRentalId?: string,
) {
  const others = await prisma.rental.findMany({
    where: {
      courtId,
      active: true,
      ...(excludeRentalId ? { id: { not: excludeRentalId } } : {}),
    },
    select: { weekdays: true, slots: true },
  })

  for (const other of others) {
    let otherWeekdays: number[] = []
    let otherSlots: { startTime: string; endTime: string; weekdays?: number[] }[] = []
    try {
      otherWeekdays = JSON.parse(other.weekdays)
      otherSlots = JSON.parse(other.slots)
    } catch {
      continue
    }
    // Só conflita se, no MESMO dia da semana, um horário de cada um se sobrepõe.
    const overlap = [...new Set(weekdays)].some((wd) =>
      slotsForWeekday(weekdays, slots, wd).some((s) =>
        slotsForWeekday(otherWeekdays, otherSlots, wd).some((os) => timesOverlap(s.startTime, s.endTime, os.startTime, os.endTime)),
      ),
    )
    if (overlap) {
      throw Object.assign(
        new Error('Já existe uma locação ativa nesta quadra com dia/horário sobreposto'),
        { statusCode: 409 },
      )
    }
  }
}

const WEEKDAY_NAMES = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado']

function badRequest(message: string) {
  return Object.assign(new Error(message), { statusCode: 400 })
}

// O mensalista precisa caber no calendário da quadra: dias em que ela funciona
// e dentro do horário de funcionamento — mesma regra do createBooking. Um
// mensalista diário (7 dias) não é barrado nos dias fechados; lá o horário
// simplesmente não é usado.
async function assertRentalFitsCalendar(
  courtId: string,
  weekdays: number[],
  slots: { startTime: string; endTime: string; weekdays?: number[] }[],
) {
  const court = await prisma.court.findFirst({ where: { id: courtId, deletedAt: null } })
  if (!court) return
  const allWeek = new Set(weekdays).size === 7
  // Mensalista não pode ocupar faixa rotativa (a quadra é da sessão rotativa).
  const shifts = await getShiftsForCourt(court)
  for (const s of slots) {
    const band = overlapsRotating(shifts, timeToMinutes(s.startTime), closingTimeToMinutes(s.endTime))
    if (band) throw badRequest(`O horário ${s.startTime}–${s.endTime} cai na faixa rotativa "${band.name}" (${band.startTime}–${band.endTime})`)
  }

  for (const wd of [...new Set(weekdays)].sort()) {
    const hours = await getDayHours(court.tenantId, wd, court)
    if (!hours.active) {
      if (allWeek) continue
      throw badRequest(`A quadra "${court.name}" não funciona ${wd === 0 || wd === 6 ? 'no' : 'na'} ${WEEKDAY_NAMES[wd]}`)
    }
    const open = timeToMinutes(hours.openTime)
    const close = closingTimeToMinutes(hours.closeTime)
    for (const s of slotsForWeekday(weekdays, slots, wd)) {
      if (timeToMinutes(s.startTime) < open || closingTimeToMinutes(s.endTime) > close) {
        throw badRequest(
          `O horário ${s.startTime}–${s.endTime} fica fora do funcionamento da quadra \"${court.name}\" (${WEEKDAY_NAMES[wd]}: ${hours.openTime}–${hours.closeTime})`,
        )
      }
    }
  }
}

// Agendamentos avulsos já marcados (de hoje em diante, dentro do período do
// mensalista) que caem num dia/horário dele — sem isso, o mesmo horário
// ficaria duplicado no calendário.
async function assertNoBookingConflict(
  courtId: string,
  weekdays: number[],
  slots: { startTime: string; endTime: string; weekdays?: number[] }[],
  startDate: Date,
  endDate: Date | null,
  excludeRentalId?: string,
) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const from = startDate > today ? startDate : today

  const bookings = await prisma.booking.findMany({
    where: {
      courtId,
      status: { in: ['CONFIRMED', 'COMPLETED'] },
      date: { gte: from, ...(endDate ? { lte: endDate } : {}) },
    },
    select: { date: true, startTime: true, endTime: true, customerName: true, rentalId: true },
    orderBy: { date: 'asc' },
  })

  const conflicts = bookings.filter(
    (b) =>
      (!excludeRentalId || b.rentalId !== excludeRentalId) &&
      slotsForWeekday(weekdays, slots, b.date.getDay()).some((s) => timesOverlap(s.startTime, s.endTime, b.startTime, b.endTime)),
  )
  if (conflicts.length === 0) return

  const fmt = (b: (typeof conflicts)[number]) =>
    `${String(b.date.getDate()).padStart(2, '0')}/${String(b.date.getMonth() + 1).padStart(2, '0')} ${b.startTime} (${b.customerName})`
  const shown = conflicts.slice(0, 3).map(fmt).join(', ')
  const more = conflicts.length > 3 ? ` e mais ${conflicts.length - 3}` : ''
  throw Object.assign(
    new Error(`Já existem ${conflicts.length} agendamento(s) neste dia/horário: ${shown}${more}. Cancele-os ou ajuste o mensalista.`),
    { statusCode: 409 },
  )
}

// Cada horário com dias próprios precisa cair em algum dia do mensalista, e
// cada dia do mensalista precisa ter ao menos um horário.
function assertScheduleConsistent(weekdays: number[], slots: { startTime: string; weekdays?: number[] }[]) {
  const orphan = slots.find((s) => s.weekdays && s.weekdays.length > 0 && !s.weekdays.some((d) => weekdays.includes(d)))
  if (orphan) throw badRequest(`O horário ${orphan.startTime} não está em nenhum dos dias do mensalista`)
  const emptyDay = [...new Set(weekdays)].find((wd) => slotsForWeekday(weekdays, slots, wd).length === 0)
  if (emptyDay !== undefined) throw badRequest(`Nenhum horário marcado para ${WEEKDAY_NAMES[emptyDay]}`)
}

export async function createRental(input: CreateRentalInput) {
  assertScheduleConsistent(input.weekdays, input.slots)
  input = { ...input, slots: normalizeRentalSlots(input.weekdays, input.slots) }
  if (input.courtId) {
    const court = await prisma.court.findFirst({ where: { id: input.courtId, deletedAt: null } })
    if (!court) throw Object.assign(new Error('Quadra não encontrada'), { statusCode: 404 })
  }
  if (input.clientId) {
    const client = await prisma.client.findFirst({ where: { id: input.clientId } })
    if (!client) throw Object.assign(new Error('Cliente não encontrado'), { statusCode: 404 })
  }
  if (input.courtId) {
    await assertNoRentalConflict(input.courtId, input.weekdays, input.slots)
    if (!input.allowAnyTime) await assertRentalFitsCalendar(input.courtId, input.weekdays, input.slots)
    await assertNoBookingConflict(
      input.courtId, input.weekdays, input.slots,
      new Date(input.startDate + 'T00:00:00'),
      input.endDate ? new Date(input.endDate + 'T00:00:00') : null,
    )
  }

  return prisma.$transaction(async (tx) => {
    const rental = await tx.rental.create({
      data: {
        courtId: input.courtId ?? null,
        clientId: input.clientId,
        clientName: input.clientName,
        clientPhone: input.clientPhone ?? null,
        weekdays: JSON.stringify(input.weekdays),
        slots: JSON.stringify(input.slots),
        startDate: new Date(input.startDate + 'T00:00:00'),
        endDate: input.endDate ? new Date(input.endDate + 'T00:00:00') : null,
        plan: input.plan ?? null,
        paymentMethod: input.paymentMethod ?? null,
        paymentDay: input.paymentDay ?? null,
        paymentFrequency: input.paymentFrequency ?? 'MONTHLY',
        notes: input.notes,
        allowAnyTime: input.allowAnyTime ?? false,
      },
      include: {
        court: { select: { id: true, name: true } },
        client: { select: { id: true, firstName: true, lastName: true } },
      },
    })

    await generateRentalPayments(rental.id, input, tx)

    return rental
  }).then(async (rental) => {
    // Gera as ocorrências na agenda; falha aqui não desfaz o cadastro (o agendador refaz).
    await syncRentalBookings(rental.id).catch((err) => console.error('[Mensalistas] Erro ao gerar agenda:', err))
    return rental
  })
}

export async function updateRental(id: string, input: UpdateRentalInput) {
  const existing = await getRental(id)

  if (input.courtId) {
    const court = await prisma.court.findFirst({ where: { id: input.courtId, deletedAt: null } })
    if (!court) throw Object.assign(new Error('Quadra não encontrada'), { statusCode: 404 })
  }
  if (input.clientId) {
    const client = await prisma.client.findFirst({ where: { id: input.clientId } })
    if (!client) throw Object.assign(new Error('Cliente não encontrado'), { statusCode: 404 })
  }

  // Mudou dias ou horários: os dias de cada horário são reconferidos contra os dias do mensalista.
  if (input.weekdays || input.slots) {
    const weekdays: number[] = input.weekdays ?? JSON.parse(existing.weekdays)
    const slots = input.slots ?? JSON.parse(existing.slots)
    assertScheduleConsistent(weekdays, slots)
    input = { ...input, slots: normalizeRentalSlots(weekdays, slots) }
  }

  const targetCourtId = input.courtId !== undefined ? input.courtId : existing.courtId
  const allowAnyTime = input.allowAnyTime ?? existing.allowAnyTime
  if (targetCourtId && (input.courtId !== undefined || input.weekdays || input.slots || input.allowAnyTime === false)) {
    const weekdays = input.weekdays ?? JSON.parse(existing.weekdays)
    const slots = input.slots ?? JSON.parse(existing.slots)
    await assertNoRentalConflict(targetCourtId, weekdays, slots, id)
    if (!allowAnyTime) await assertRentalFitsCalendar(targetCourtId, weekdays, slots)
  }

  // Mudou onde/quando o mensalista ocupa o calendário: reconfere contra os agendamentos já marcados.
  const changesCalendar = input.courtId !== undefined || input.weekdays || input.slots || input.startDate || input.endDate !== undefined
  const willBeActive = input.active !== undefined ? input.active : existing.active
  if (targetCourtId && willBeActive && (changesCalendar || input.active === true)) {
    const endDate = input.endDate !== undefined ? input.endDate : existing.endDate?.toISOString().slice(0, 10)
    await assertNoBookingConflict(
      targetCourtId,
      input.weekdays ?? JSON.parse(existing.weekdays),
      input.slots ?? JSON.parse(existing.slots),
      input.startDate ? new Date(input.startDate + 'T00:00:00') : existing.startDate,
      endDate ? new Date(endDate + 'T00:00:00') : null,
      id,
    )
  }

  const updated = await prisma.rental.update({
    where: { id },
    data: {
      ...(input.courtId !== undefined && { courtId: input.courtId || null }),
      ...(input.clientId !== undefined && { clientId: input.clientId }),
      ...(input.clientName && { clientName: input.clientName }),
      ...(input.clientPhone !== undefined && { clientPhone: input.clientPhone ?? null }),
      ...(input.weekdays && { weekdays: JSON.stringify(input.weekdays) }),
      ...(input.slots && { slots: JSON.stringify(input.slots) }),
      ...(input.startDate && { startDate: new Date(input.startDate + 'T00:00:00') }),
      ...(input.endDate !== undefined && { endDate: input.endDate ? new Date(input.endDate + 'T00:00:00') : null }),
      ...(input.plan !== undefined && { plan: input.plan ?? null }),
      ...(input.paymentMethod !== undefined && { paymentMethod: input.paymentMethod ?? null }),
      ...(input.paymentDay !== undefined && { paymentDay: input.paymentDay ?? null }),
      ...(input.paymentFrequency !== undefined && { paymentFrequency: input.paymentFrequency ?? null }),
      ...(input.notes !== undefined && { notes: input.notes }),
      ...(input.active !== undefined && { active: input.active }),
      ...(input.allowAnyTime !== undefined && { allowAnyTime: input.allowAnyTime }),
    },
    include: {
      court: { select: { id: true, name: true } },
      client: { select: { id: true, firstName: true, lastName: true } },
    },
  })

  // Regenerate payments when financial structure changes
  const needsRegen = input.weekdays || input.slots || input.startDate || input.endDate !== undefined
    || input.paymentFrequency !== undefined || input.paymentDay !== undefined
  if (needsRegen) {
    await prisma.$transaction(async (tx) => {
      // Only delete PENDING payments — PAID payments represent real money received and must be preserved
      await tx.rentalPayment.deleteMany({ where: { rentalId: id, status: 'PENDING' } })
      const full = await tx.rental.findFirst({ where: { id } })
      if (full) {
        await generateRentalPayments(id, {
          weekdays: JSON.parse(full.weekdays),
          slots: JSON.parse(full.slots),
          startDate: full.startDate.toISOString().slice(0, 10),
          endDate: full.endDate?.toISOString().slice(0, 10),
          paymentDay: full.paymentDay,
          paymentFrequency: full.paymentFrequency,
        }, tx)
      }
    })
  }

  // Dia/horário/valor/período/ativo mudaram: a agenda acompanha o cadastro.
  await syncRentalBookings(id).catch((err) => console.error('[Mensalistas] Erro ao atualizar agenda:', err))

  return updated
}

export async function deleteRental(id: string) {
  await getRental(id)
  const paidCount = await prisma.rentalPayment.count({ where: { rentalId: id, status: 'PAID' } })
  if (paidCount > 0)
    throw Object.assign(
      new Error('Locação com pagamentos registrados não pode ser excluída. Desative-a.'),
      { statusCode: 409 },
    )
  await removeFutureRentalBookings(id)
  return prisma.rental.delete({ where: { id } })
}

export async function listRentalPayments(rentalId: string) {
  const existing = await prisma.rentalPayment.findMany({
    where: { rentalId },
    orderBy: { dueDate: 'asc' },
  })

  // Backfill for rentals created before the payments system
  if (existing.length === 0) {
    const rental = await prisma.rental.findFirst({ where: { id: rentalId } })
    if (rental) {
      await generateRentalPayments(rentalId, {
        weekdays: JSON.parse(rental.weekdays),
        slots: JSON.parse(rental.slots),
        startDate: rental.startDate.toISOString().slice(0, 10),
        endDate: rental.endDate?.toISOString().slice(0, 10),
        paymentDay: rental.paymentDay,
        paymentFrequency: rental.paymentFrequency,
      })
      return prisma.rentalPayment.findMany({ where: { rentalId }, orderBy: { dueDate: 'asc' } })
    }
  }

  return existing
}

export async function toggleRentalPayment(paymentId: string, paid: boolean) {
  const updated = await prisma.rentalPayment.update({
    where: { id: paymentId },
    data: {
      status: paid ? 'PAID' : 'PENDING',
      paidAt: paid ? new Date() : null,
    },
  })

  // Auto-inactivate rental when all payments are paid; reactivate when one is reverted to pending
  if (paid) {
    const all = await prisma.rentalPayment.findMany({
      where: { rentalId: updated.rentalId },
      select: { status: true },
    })
    if (all.length > 0 && all.every(p => p.status === 'PAID')) {
      await prisma.rental.update({ where: { id: updated.rentalId }, data: { active: false } })
    }
  } else {
    const rental = await prisma.rental.findFirst({ where: { id: updated.rentalId }, select: { active: true } })
    if (rental && !rental.active) {
      await prisma.rental.update({ where: { id: updated.rentalId }, data: { active: true } })
    }
  }
  // active pode ter mudado (quitou tudo / reabriu): reflete na agenda.
  await syncRentalBookings(updated.rentalId).catch((err) => console.error('[Mensalistas] Erro ao atualizar agenda:', err))

  return updated
}

export async function getOverdueRentalPayments() {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return prisma.rentalPayment.findMany({
    where: { status: 'PENDING', dueDate: { lt: today } },
    include: {
      rental: { select: { id: true, clientName: true, active: true } },
    },
    orderBy: { dueDate: 'asc' },
    take: 20,
  })
}

export async function getRentalReport(startDate?: string, endDate?: string) {
  const allRentals = await prisma.rental.findMany({
    include: { court: { select: { id: true, name: true } } },
  })

  const periodStart = startDate ? new Date(startDate + 'T00:00:00') : new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  const periodEnd = endDate ? new Date(endDate + 'T23:59:59') : new Date()

  let totalEstimatedRevenue = 0
  const courtMap = new Map<string, { name: string; count: number; revenue: number }>()
  const weekdayCount: number[] = Array(7).fill(0)

  for (const rental of allRentals) {
    if (!rental.active) continue
    const rentalStart = rental.startDate > periodStart ? rental.startDate : periodStart
    const rentalEnd = rental.endDate ? (rental.endDate < periodEnd ? rental.endDate : periodEnd) : periodEnd
    if (rentalStart > rentalEnd) continue

    const weekdays: number[] = JSON.parse(rental.weekdays)
    const slots: { startTime: string; endTime: string; price: number; weekdays?: number[] }[] = JSON.parse(rental.slots)

    const existing = rental.courtId && rental.court
      ? courtMap.get(rental.courtId) ?? { name: rental.court.name, count: 0, revenue: 0 }
      : null

    for (const wd of weekdays) {
      const slotRevenue = dayRevenue(weekdays, slots, wd)
      const occurrences = countWeekdayOccurrences(wd, rentalStart, rentalEnd)
      totalEstimatedRevenue += occurrences * slotRevenue
      weekdayCount[wd] += occurrences
      if (existing) {
        existing.count += occurrences
        existing.revenue += occurrences * slotRevenue
      }
    }

    if (rental.courtId && existing) {
      courtMap.set(rental.courtId, existing)
    }
  }

  const activeCount = allRentals.filter(r => r.active).length
  const inactiveCount = allRentals.filter(r => !r.active).length

  return {
    activeCount,
    inactiveCount,
    totalCount: allRentals.length,
    estimatedRevenue: totalEstimatedRevenue,
    topCourts: Array.from(courtMap.entries())
      .map(([id, d]) => ({ id, ...d }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5),
    weekdayActivity: weekdayCount.map((count, day) => ({ day, count })),
  }
}

export async function getRentalsForDate(courtId: string, date: string) {
  const d = new Date(date + 'T00:00:00')
  return prisma.rental.findMany({
    where: {
      courtId,
      active: true,
      startDate: { lte: d },
      OR: [{ endDate: null }, { endDate: { gte: d } }],
    },
    select: { clientName: true, weekdays: true, slots: true },
  })
}
