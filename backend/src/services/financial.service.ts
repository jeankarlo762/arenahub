import { prisma, Prisma } from '../config/database'
import { isPaginationRequested, resolvePagination, PaginationParams } from '../utils/pagination'

interface DateRange {
  startDate?: string
  endDate?: string
  source?: string // 'courts' | 'bar' | 'rentals' | 'all'
}

// Horário de negócio fixo em -03:00 (Brasil não observa horário de verão desde
// 2019) — evita que a virada do dia dependa do fuso do processo Node.
function buildDateFilter(startDate?: string, endDate?: string) {
  if (!startDate && !endDate) return undefined
  const filter: Record<string, Date> = {}
  if (startDate) filter.gte = new Date(startDate + 'T00:00:00-03:00')
  if (endDate) {
    const end = new Date(endDate + 'T00:00:00-03:00')
    end.setDate(end.getDate() + 1)
    filter.lt = end
  }
  return filter
}

async function getCourtsSummary(startDate?: string, endDate?: string) {
  const dateFilter = buildDateFilter(startDate, endDate)
  const paidPayments = await prisma.payment.findMany({
    where: { status: 'PAID', ...(dateFilter ? { paidAt: dateFilter } : {}) },
    select: { amount: true },
  })
  const pendingPayments = await prisma.payment.findMany({
    where: { status: 'PENDING', ...(dateFilter ? { createdAt: dateFilter } : {}) },
    select: { amount: true },
  })
  const receivedDec = paidPayments.reduce((sum, p) => sum.plus(p.amount), new Prisma.Decimal(0))
  const pendingDec = pendingPayments.reduce((sum, p) => sum.plus(p.amount), new Prisma.Decimal(0))
  const received = receivedDec.toNumber()
  const pending = pendingDec.toNumber()
  return {
    total: receivedDec.plus(pendingDec).toNumber(),
    received,
    pending,
    paymentCount: paidPayments.length + pendingPayments.length,
  }
}

async function getRentalRevenueSummary(startDate?: string, endDate?: string) {
  const dateFilter = startDate || endDate ? buildDateFilter(startDate, endDate) : undefined
  const paidPayments = await prisma.rentalPayment.findMany({
    where: { status: 'PAID', ...(dateFilter ? { paidAt: dateFilter } : {}) },
    select: { amount: true },
  })
  const pendingPayments = await prisma.rentalPayment.findMany({
    where: { status: 'PENDING', ...(dateFilter ? { dueDate: dateFilter } : {}) },
    select: { amount: true },
  })
  const receivedDec = paidPayments.reduce((sum, p) => sum.plus(p.amount), new Prisma.Decimal(0))
  const pendingDec = pendingPayments.reduce((sum, p) => sum.plus(p.amount), new Prisma.Decimal(0))
  const received = receivedDec.toNumber()
  const pending = pendingDec.toNumber()
  return {
    total: receivedDec.plus(pendingDec).toNumber(),
    received,
    pending,
    paymentCount: paidPayments.length + pendingPayments.length,
  }
}

async function getBarRevenueSummary(startDate?: string, endDate?: string) {
  const dateFilter = buildDateFilter(startDate, endDate)
  const orders = await prisma.barOrder.findMany({
    where: { status: 'CLOSED', ...(dateFilter ? { createdAt: dateFilter } : {}) },
    select: { total: true },
  })
  const revenue = orders.reduce((sum, o) => sum.plus(o.total), new Prisma.Decimal(0)).toNumber()
  return { total: revenue, received: revenue, pending: 0, paymentCount: orders.length }
}

export async function getSummary({ startDate, endDate, source = 'courts' }: DateRange) {
  const bookingCount = await prisma.booking.count({
    where: startDate || endDate ? { createdAt: buildDateFilter(startDate, endDate) } : undefined,
  })

  if (source === 'bar') {
    const bar = await getBarRevenueSummary(startDate, endDate)
    return { ...bar, bookingCount }
  }

  if (source === 'rentals') {
    const rentals = await getRentalRevenueSummary(startDate, endDate)
    return { ...rentals, bookingCount }
  }

  if (source === 'all') {
    const [courts, bar, rentals] = await Promise.all([
      getCourtsSummary(startDate, endDate),
      getBarRevenueSummary(startDate, endDate),
      getRentalRevenueSummary(startDate, endDate),
    ])
    return {
      total: new Prisma.Decimal(courts.total).plus(bar.total).plus(rentals.total).toNumber(),
      received: new Prisma.Decimal(courts.received).plus(bar.received).plus(rentals.received).toNumber(),
      pending: new Prisma.Decimal(courts.pending).plus(rentals.pending).toNumber(),
      paymentCount: courts.paymentCount + bar.paymentCount + rentals.paymentCount,
      bookingCount,
    }
  }

  // 'courts' (default)
  const courts = await getCourtsSummary(startDate, endDate)
  return { ...courts, bookingCount }
}

export async function getDailyRevenue({ startDate, endDate, days = 30, source = 'courts' }: DateRange & { days?: number }) {
  const end = endDate ? new Date(endDate + 'T00:00:00-03:00') : new Date()
  // endExclusive = start of the day AFTER endDate so we capture the full endDate
  const endExclusive = new Date(end.getTime() + 24 * 60 * 60 * 1000)
  const start = startDate
    ? new Date(startDate + 'T00:00:00-03:00')
    : new Date(end.getTime() - days * 24 * 60 * 60 * 1000)

  const dailyMap = new Map<string, Prisma.Decimal>()
  const cursor = new Date(start)
  while (cursor <= end) {
    dailyMap.set(cursor.toISOString().slice(0, 10), new Prisma.Decimal(0))
    cursor.setDate(cursor.getDate() + 1)
  }

  if (source !== 'bar') {
    const payments = await prisma.payment.findMany({
      where: { status: 'PAID', paidAt: { gte: start, lt: endExclusive } },
      select: { amount: true, paidAt: true },
    })
    for (const p of payments) {
      if (!p.paidAt) continue
      const key = p.paidAt.toISOString().slice(0, 10)
      dailyMap.set(key, (dailyMap.get(key) ?? new Prisma.Decimal(0)).plus(p.amount))
    }
  }

  if (source === 'bar' || source === 'all') {
    const orders = await prisma.barOrder.findMany({
      where: { status: 'CLOSED', createdAt: { gte: start, lt: endExclusive } },
      select: { total: true, createdAt: true },
    })
    for (const o of orders) {
      const key = o.createdAt.toISOString().slice(0, 10)
      dailyMap.set(key, (dailyMap.get(key) ?? new Prisma.Decimal(0)).plus(o.total))
    }
  }

  if (source === 'rentals' || source === 'all') {
    const rentalPayments = await prisma.rentalPayment.findMany({
      where: { status: 'PAID', paidAt: { gte: start, lt: endExclusive } },
      select: { amount: true, paidAt: true },
    })
    for (const p of rentalPayments) {
      if (!p.paidAt) continue
      const key = p.paidAt.toISOString().slice(0, 10)
      dailyMap.set(key, (dailyMap.get(key) ?? new Prisma.Decimal(0)).plus(p.amount))
    }
  }

  return Array.from(dailyMap.entries()).map(([date, revenue]) => ({ date, revenue: revenue.toNumber() }))
}

export async function getRevenueByCourt({ startDate, endDate, page, pageSize }: DateRange & PaginationParams) {
  const dateFilter = buildDateFilter(startDate, endDate)
  const payments = await prisma.payment.findMany({
    where: { status: 'PAID', ...(dateFilter ? { paidAt: dateFilter } : {}) },
    include: { booking: { include: { court: { select: { id: true, name: true } } } } },
  })
  const courtMap = new Map<string, { name: string; revenue: Prisma.Decimal; count: number }>()
  for (const p of payments) {
    const court = p.booking.court
    const existing = courtMap.get(court.id) ?? { name: court.name, revenue: new Prisma.Decimal(0), count: 0 }
    existing.revenue = existing.revenue.plus(p.amount)
    existing.count += 1
    courtMap.set(court.id, existing)
  }
  const results = Array.from(courtMap.entries()).map(([id, data]) => ({
    id,
    name: data.name,
    revenue: data.revenue.toNumber(),
    count: data.count,
  }))

  if (!isPaginationRequested({ page, pageSize })) return results

  const resolved = resolvePagination({ page, pageSize })
  return {
    items: results.slice(resolved.skip, resolved.skip + resolved.take),
    total: results.length,
    page: resolved.page,
    pageSize: resolved.pageSize,
  }
}

export async function getTransactions({ startDate, endDate, source = 'all', page, pageSize }: DateRange & PaginationParams) {
  const dateFilter = buildDateFilter(startDate, endDate)
  const transactions: Array<{
    id: string; date: string; type: 'court' | 'bar' | 'rental'; customerName: string;
    description: string; amount: number; method: string; status?: string
  }> = []

  // Court payments
  if (source === 'courts' || source === 'all') {
    const payments = await prisma.payment.findMany({
      where: { status: 'PAID', ...(dateFilter ? { paidAt: dateFilter } : {}) },
      include: { booking: { include: { court: { select: { name: true } } } } },
      orderBy: { paidAt: 'desc' },
    })
    for (const p of payments) {
      transactions.push({
        id: p.id,
        date: (p.paidAt ?? p.createdAt).toISOString().slice(0, 10),
        type: 'court',
        customerName: p.booking.customerName,
        description: `Quadra ${p.booking.court.name} · ${p.booking.startTime}–${p.booking.endTime}`,
        amount: Number(p.amount),
        method: p.method,
        status: p.status,
      })
    }
  }

  // Bar transactions (new model - after paidAmount feature)
  if (source === 'bar' || source === 'all') {
    const barTx = await prisma.barTransaction.findMany({
      where: dateFilter ? { createdAt: dateFilter } : {},
      include: { order: { select: { customerName: true, number: true } } },
      orderBy: { createdAt: 'desc' },
    })
    for (const t of barTx) {
      transactions.push({
        id: t.id,
        date: t.createdAt.toISOString().slice(0, 10),
        type: 'bar',
        customerName: t.order.customerName,
        description: `Comanda #${t.order.number}`,
        amount: Number(t.amount),
        method: t.paymentMethod,
      })
    }
  }

  // Rental (mensalista) payments — paid, filtered by paidAt like the summary card
  if (source === 'rentals' || source === 'all') {
    const rentalPayments = await prisma.rentalPayment.findMany({
      where: { status: 'PAID', ...(dateFilter ? { paidAt: dateFilter } : {}) },
      include: { rental: { include: { court: { select: { name: true } } } } },
      orderBy: { paidAt: 'desc' },
    })
    for (const p of rentalPayments) {
      transactions.push({
        id: p.id,
        date: (p.paidAt ?? p.createdAt).toISOString().slice(0, 10),
        type: 'rental',
        customerName: p.rental.clientName,
        description: p.rental.court ? `Mensalidade · Quadra ${p.rental.court.name}` : 'Mensalidade',
        amount: Number(p.amount),
        method: p.rental.paymentMethod ?? 'UNKNOWN',
        status: p.status,
      })
    }
  }

  // Sort all by date desc
  const sorted = transactions.sort((a, b) => b.date.localeCompare(a.date))

  if (!isPaginationRequested({ page, pageSize })) return sorted

  const resolved = resolvePagination({ page, pageSize })
  return {
    items: sorted.slice(resolved.skip, resolved.skip + resolved.take),
    total: sorted.length,
    page: resolved.page,
    pageSize: resolved.pageSize,
  }
}

export async function getRevenueByMethod({ startDate, endDate, source = 'courts' }: DateRange) {
  const dateFilter = buildDateFilter(startDate, endDate)
  const methodMap = new Map<string, { revenue: Prisma.Decimal; count: number }>()
  const add = (method: string, amount: Prisma.Decimal, count = 1) => {
    const key = method || 'UNKNOWN'
    const existing = methodMap.get(key) ?? { revenue: new Prisma.Decimal(0), count: 0 }
    existing.revenue = existing.revenue.plus(amount)
    existing.count += count
    methodMap.set(key, existing)
  }

  // Court payments
  if (source === 'courts' || source === 'all') {
    const payments = await prisma.payment.findMany({
      where: { status: 'PAID', ...(dateFilter ? { paidAt: dateFilter } : {}) },
      select: { amount: true, method: true },
    })
    for (const p of payments) add(p.method, p.amount)
  }

  // Bar payments (per-transaction model)
  if (source === 'bar' || source === 'all') {
    const barTx = await prisma.barTransaction.findMany({
      where: dateFilter ? { createdAt: dateFilter } : {},
      select: { amount: true, paymentMethod: true },
    })
    for (const t of barTx) add(t.paymentMethod, t.amount)
  }

  // Rentals — only count PAID RentalPayment records, grouped by rental.paymentMethod
  if (source === 'rentals' || source === 'all') {
    const rentalPayments = await prisma.rentalPayment.findMany({
      where: { status: 'PAID', ...(dateFilter ? { paidAt: dateFilter } : {}) },
      include: { rental: { select: { paymentMethod: true } } },
    })
    for (const p of rentalPayments) {
      add(p.rental.paymentMethod ?? 'UNKNOWN', p.amount)
    }
  }

  return Array.from(methodMap.entries()).map(([method, data]) => ({ method, revenue: data.revenue.toNumber(), count: data.count }))
}
