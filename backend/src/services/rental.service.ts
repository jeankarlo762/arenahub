import { prisma, Db } from '../shared/config/database'
import { CreateRentalInput, UpdateRentalInput } from '../schemas/rental.schema'
import { timesOverlap, timeToMinutes, closingTimeToMinutes, minutesToTime } from '../shared/lib/date'
import { getCourt, getCourtDayGrid } from './court.service'
import { getDayHours } from './business-hours.service'
import { getShiftsForCourt, overlapsRotating } from './shift.service'
import { slotsForWeekday, dayRevenue, normalizeRentalSlots } from '../utils/rental-schedule'
import { syncRentalBookings, removeFutureRentalBookings } from './rental-booking.service'
import { isPaginationRequested, resolvePagination } from '../shared/http/pagination'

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
  // Plano com valor mensal fixo: cada mês cheio cobra este valor, não importa
  // se o mês tem 4 ou 5 ocorrências. Mês incompleto cobra pelas ocorrências,
  // limitado ao valor fixo.
  monthlyPrice?: number | null
  // Já pago até esta data (YYYY-MM-DD): ao refazer as cobranças, o período
  // coberto por parcelas pagas não é cobrado de novo.
  coveredUntil?: string | null
}

export interface PlannedRentalPayment {
  dueDate: Date
  amount: number
  periodStart: Date
  periodEnd: Date
}

function addDays(d: Date, days: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days)
}

// Mesmo dia do mês, N meses depois (31/01 + 1 mês = 28 ou 29/02).
export function addMonthsClamped(d: Date, months: number): Date {
  const target = new Date(d.getFullYear(), d.getMonth() + months, 1)
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
  return new Date(target.getFullYear(), target.getMonth(), Math.min(d.getDate(), lastDay))
}

// Vencimento dentro do ciclo: o primeiro "dia X" a partir do início do ciclo.
function dueDateInCycle(cycleStart: Date, cycleEnd: Date, paymentDay: number | null | undefined): Date {
  if (!paymentDay) return cycleStart
  for (let m = 0; m < 2; m++) {
    const base = new Date(cycleStart.getFullYear(), cycleStart.getMonth() + m, 1)
    const lastDay = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate()
    const candidate = new Date(base.getFullYear(), base.getMonth(), Math.min(paymentDay, lastDay))
    if (candidate >= cycleStart) return candidate <= cycleEnd ? candidate : cycleStart
  }
  return cycleStart
}

function occurrenceValue(input: RentalPaymentInput, from: Date, to: Date): number {
  let total = 0
  for (const wd of input.weekdays) {
    total += countWeekdayOccurrences(wd, from, to) * dayRevenue(input.weekdays, input.slots, wd)
  }
  return Math.round(total * 100) / 100
}

// Cobranças que o cadastro do mensalista gera: uma por ciclo mensal contado a
// partir da data de início (plano de 1 mês = 1 cobrança), ou uma por dia de
// uso no plano diário. Sem valor fixo, cada ciclo cobra ocorrências × valor
// do horário; com valor fixo, cada ciclo cheio cobra o valor fixo.
export function computeRentalPayments(input: RentalPaymentInput): PlannedRentalPayment[] {
  if (input.weekdays.length === 0) return []

  const startDate = new Date(input.startDate + 'T00:00:00')
  // Sem término: gera um ano de cobranças (o término é exclusivo do 12º mês).
  const endDate = input.endDate
    ? new Date(input.endDate + 'T00:00:00')
    : addDays(addMonthsClamped(startDate, 12), -1)
  const coveredUntil = input.coveredUntil ? new Date(input.coveredUntil + 'T00:00:00') : null

  const frequency = input.paymentFrequency ?? 'MONTHLY'
  // periodStart/periodEnd: intervalo de ocorrências que aquela cobrança
  // protege — usado pelo agendador de liberação automática (mensalista
  // público) pra saber se a próxima ocorrência ainda está coberta por uma
  // cobrança paga.
  const payments: PlannedRentalPayment[] = []

  if (frequency === 'DAILY') {
    const cur = new Date(startDate)
    while (cur <= endDate) {
      if ((!coveredUntil || cur > coveredUntil) && slotsForWeekday(input.weekdays, input.slots, cur.getDay()).length > 0) {
        payments.push({ dueDate: new Date(cur), amount: dayRevenue(input.weekdays, input.slots, cur.getDay()), periodStart: new Date(cur), periodEnd: new Date(cur) })
      }
      cur.setDate(cur.getDate() + 1)
    }
    return payments
  }

  // MONTHLY — ciclos a partir do dia de início (26/10 → 25/11, 26/11 → 25/12…)
  const fixed = input.monthlyPrice != null && input.monthlyPrice > 0 ? input.monthlyPrice : null
  for (let i = 0; ; i++) {
    const cycleStart = addMonthsClamped(startDate, i)
    if (cycleStart > endDate) break
    const fullEnd = addDays(addMonthsClamped(startDate, i + 1), -1)
    const cycleEnd = fullEnd < endDate ? fullEnd : endDate
    if (coveredUntil && cycleEnd <= coveredUntil) continue

    const effectiveStart = coveredUntil && coveredUntil >= cycleStart ? addDays(coveredUntil, 1) : cycleStart
    const isFullCycle = effectiveStart.getTime() === cycleStart.getTime() && cycleEnd.getTime() === fullEnd.getTime()
    const byOccurrence = occurrenceValue(input, effectiveStart, cycleEnd)
    const amount = fixed !== null ? (isFullCycle ? fixed : Math.min(fixed, byOccurrence)) : byOccurrence

    payments.push({
      dueDate: dueDateInCycle(effectiveStart, cycleEnd, input.paymentDay),
      amount,
      periodStart: effectiveStart,
      periodEnd: cycleEnd,
    })
  }

  return payments
}

// Dados de cobrança a partir do cadastro salvo.
function rentalPaymentInput(r: {
  weekdays: string; slots: string; startDate: Date; endDate: Date | null
  paymentDay: number | null; paymentFrequency: string | null; monthlyPrice: unknown
}): RentalPaymentInput {
  return {
    weekdays: JSON.parse(r.weekdays),
    slots: JSON.parse(r.slots),
    startDate: r.startDate.toISOString().slice(0, 10),
    endDate: r.endDate?.toISOString().slice(0, 10),
    paymentDay: r.paymentDay,
    paymentFrequency: r.paymentFrequency,
    monthlyPrice: r.monthlyPrice != null ? Number(r.monthlyPrice) : null,
  }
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
          `O horário ${s.startTime}–${s.endTime} fica fora do funcionamento da quadra "${court.name}" (${WEEKDAY_NAMES[wd]}: ${hours.openTime}–${hours.closeTime})`,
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
        monthlyPrice: input.paymentFrequency === 'DAILY' ? null : (input.monthlyPrice ?? null),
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
      ...(input.monthlyPrice !== undefined && { monthlyPrice: input.paymentFrequency === 'DAILY' ? null : (input.monthlyPrice ?? null) }),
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
    || input.paymentFrequency !== undefined || input.paymentDay !== undefined || input.monthlyPrice !== undefined
  if (needsRegen) {
    await prisma.$transaction(async (tx) => {
      // Only delete PENDING payments — PAID payments represent real money received and must be preserved
      await tx.rentalPayment.deleteMany({ where: { rentalId: id, status: 'PENDING' } })
      const full = await tx.rental.findFirst({ where: { id } })
      if (full) {
        // O período já coberto por parcelas pagas não é cobrado de novo
        // (antes, editar o mensalista gerava outra cobrança para meses pagos).
        const lastPaid = await tx.rentalPayment.findFirst({
          where: { rentalId: id, status: 'PAID' },
          orderBy: [{ periodEnd: 'desc' }, { dueDate: 'desc' }],
          select: { periodEnd: true, dueDate: true },
        })
        await generateRentalPayments(id, {
          ...rentalPaymentInput(full),
          coveredUntil: lastPaid ? (lastPaid.periodEnd ?? lastPaid.dueDate).toISOString().slice(0, 10) : null,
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
      await generateRentalPayments(rentalId, rentalPaymentInput(rental))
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

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const payments = await prisma.rentalPayment.findMany({
    where: { rentalId: { in: allRentals.map((r) => r.id) } },
    select: { rentalId: true, amount: true, status: true, dueDate: true, paidAt: true },
    orderBy: { dueDate: 'asc' },
  })
  const inPeriodOf = (rentalId: string) =>
    payments.filter((p) => p.rentalId === rentalId && p.dueDate >= periodStart && p.dueDate <= periodEnd)

  let totalEstimatedRevenue = 0
  // Por quadra: quantos mensalistas e a receita estimada no período.
  const courtMap = new Map<string, { name: string; rentals: number; revenue: number }>()
  // Por dia da semana: quantos mensalistas jogam naquele dia.
  const weekdayCount: number[] = Array(7).fill(0)

  for (const rental of allRentals) {
    if (!rental.active) continue
    const rentalStart = rental.startDate > periodStart ? rental.startDate : periodStart
    const rentalEnd = rental.endDate ? (rental.endDate < periodEnd ? rental.endDate : periodEnd) : periodEnd
    if (rentalStart > rentalEnd) continue

    const weekdays: number[] = JSON.parse(rental.weekdays)
    const slots: { startTime: string; endTime: string; price: number; weekdays?: number[] }[] = JSON.parse(rental.slots)

    // Receita prevista = cobranças com vencimento no período (bate com o
    // valor fixo, quando houver); sem cobranças geradas, estima pelos horários.
    const hasPayments = payments.some((p) => p.rentalId === rental.id)
    let revenue = hasPayments ? inPeriodOf(rental.id).reduce((sum, p) => sum + Number(p.amount), 0) : 0
    for (const wd of weekdays) {
      if (!hasPayments) revenue += countWeekdayOccurrences(wd, rentalStart, rentalEnd) * dayRevenue(weekdays, slots, wd)
      weekdayCount[wd] += 1
    }
    totalEstimatedRevenue += revenue

    if (rental.courtId && rental.court) {
      const existing = courtMap.get(rental.courtId) ?? { name: rental.court.name, rentals: 0, revenue: 0 }
      existing.rentals += 1
      existing.revenue += revenue
      courtMap.set(rental.courtId, existing)
    }
  }

  const activeCount = allRentals.filter(r => r.active).length
  const inactiveCount = allRentals.filter(r => !r.active).length

  // Relatório por mensalista: cobranças com vencimento no período (pago,
  // pendente e vencido) + próximo vencimento em aberto.
  const rows = allRentals.map((rental) => {
    const own = payments.filter((p) => p.rentalId === rental.id)
    const inPeriod = inPeriodOf(rental.id)
    const sum = (list: typeof own) => Math.round(list.reduce((s, p) => s + Number(p.amount), 0) * 100) / 100
    const paid = inPeriod.filter((p) => p.status === 'PAID')
    const pending = inPeriod.filter((p) => p.status !== 'PAID')
    const overdueAll = own.filter((p) => p.status !== 'PAID' && p.dueDate < today)
    const next = own.find((p) => p.status !== 'PAID' && p.dueDate >= today) ?? null
    const weekdays: number[] = JSON.parse(rental.weekdays)
    const slots: { startTime: string; endTime: string; price: number; weekdays?: number[] }[] = JSON.parse(rental.slots)
    return {
      id: rental.id,
      clientName: rental.clientName,
      clientPhone: rental.clientPhone,
      court: rental.court?.name ?? null,
      weekdays,
      slots,
      plan: rental.plan,
      paymentFrequency: rental.paymentFrequency,
      monthlyPrice: rental.monthlyPrice != null ? Number(rental.monthlyPrice) : null,
      active: rental.active,
      startDate: rental.startDate.toISOString().slice(0, 10),
      endDate: rental.endDate ? rental.endDate.toISOString().slice(0, 10) : null,
      paidInPeriod: sum(paid),
      pendingInPeriod: sum(pending),
      overdue: sum(overdueAll),
      overdueCount: overdueAll.length,
      nextDue: next ? { date: next.dueDate.toISOString().slice(0, 10), amount: Number(next.amount) } : null,
    }
  })
  const round = (v: number) => Math.round(v * 100) / 100

  return {
    activeCount,
    inactiveCount,
    totalCount: allRentals.length,
    estimatedRevenue: Math.round(totalEstimatedRevenue * 100) / 100,
    paidInPeriod: round(rows.reduce((s, r) => s + r.paidInPeriod, 0)),
    pendingInPeriod: round(rows.reduce((s, r) => s + r.pendingInPeriod, 0)),
    overdueTotal: round(rows.reduce((s, r) => s + r.overdue, 0)),
    rentals: rows,
    // Formato esperado pela tela (Mensalistas › Relatório e Relatórios).
    topCourts: Array.from(courtMap.entries())
      .map(([id, d]) => ({ id, courtName: d.name, rentalCount: d.rentals, estimatedRevenue: Math.round(d.revenue * 100) / 100 }))
      .sort((a, b) => b.rentalCount - a.rentalCount || b.estimatedRevenue - a.estimatedRevenue)
      .slice(0, 5),
    weekdayActivity: weekdayCount.map((rentalCount, weekday) => ({ weekday, rentalCount })),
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

// Horários que o formulário de mensalista oferece: a MESMA grade da agenda da
// quadra (duração/passo configurados), por dia da semana, já marcando o que
// está ocupado por outro mensalista ou por agendamento avulso de hoje em
// diante. O cadastro continua validando tudo no servidor (assertNoRentalConflict
// e assertNoBookingConflict) — isto só evita escolher um horário que vai falhar.
export async function getRentalSlotOptions(courtId: string, excludeRentalId?: string) {
  const court = await getCourt(courtId)

  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const [rentals, bookings] = await Promise.all([
    prisma.rental.findMany({
      where: { courtId, active: true, ...(excludeRentalId ? { id: { not: excludeRentalId } } : {}) },
      select: { weekdays: true, slots: true },
    }),
    prisma.booking.findMany({
      where: {
        courtId,
        status: { in: ['CONFIRMED', 'COMPLETED'] },
        date: { gte: today },
        ...(excludeRentalId ? { OR: [{ rentalId: null }, { rentalId: { not: excludeRentalId } }] } : {}),
      },
      select: { date: true, startTime: true, endTime: true },
    }),
  ])

  const parsed = rentals.flatMap((r) => {
    try {
      return [{ weekdays: JSON.parse(r.weekdays) as number[], slots: JSON.parse(r.slots) as { startTime: string; endTime: string; weekdays?: number[] }[] }]
    } catch {
      return []
    }
  })

  const days = []
  let slotMinutes = court.slotMinutes
  for (let weekday = 0; weekday < 7; weekday++) {
    const grid = await getCourtDayGrid(court, weekday)
    slotMinutes = grid.slotMinutes
    const slots = grid.allSlots.map((startTime) => {
      const endTime = minutesToTime(timeToMinutes(startTime) + grid.slotMinutes)
      const busy =
        parsed.some((r) =>
          slotsForWeekday(r.weekdays, r.slots, weekday).some((os) => timesOverlap(startTime, endTime, os.startTime, os.endTime)),
        ) ||
        bookings.some((b) => b.date.getDay() === weekday && timesOverlap(startTime, endTime, b.startTime, b.endTime))
      return { startTime, endTime, free: !busy }
    })
    days.push({ weekday, open: grid.hours.active, slots })
  }
  return { slotMinutes, days }
}
