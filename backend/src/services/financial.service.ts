import { prisma, Prisma } from '../shared/config/database'
import { isPaginationRequested, resolvePagination, PaginationParams } from '../shared/http/pagination'
import { loadBarReceipts, loadLegacyClosedOrders } from './bar-receipts.service'
import { loadManualIncome } from './manual-entry.service'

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
  // Vagas do rotativo recebidas nas comandas contam como receita de quadra.
  const rotating = (await loadBarReceipts(dateFilter)).filter((r) => r.servicePart > 0)
  const rotatingDec = rotating.reduce((sum, r) => sum.plus(r.servicePart), new Prisma.Decimal(0))
  const receivedDec = paidPayments.reduce((sum, p) => sum.plus(p.amount), new Prisma.Decimal(0)).plus(rotatingDec)
  const pendingDec = pendingPayments.reduce((sum, p) => sum.plus(p.amount), new Prisma.Decimal(0))
  const received = receivedDec.toNumber()
  const pending = pendingDec.toNumber()
  return {
    total: receivedDec.plus(pendingDec).toNumber(),
    received,
    pending,
    paymentCount: paidPayments.length + pendingPayments.length + rotating.length,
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

// Bar = só o consumo de produtos, pelo que foi RECEBIDO (inclui pagamento
// parcial de comanda ainda aberta). A vaga do rotativo fica em Quadras.
async function getBarRevenueSummary(startDate?: string, endDate?: string) {
  const dateFilter = buildDateFilter(startDate, endDate)
  const receipts = (await loadBarReceipts(dateFilter)).filter((r) => r.productPart > 0)
  const legacy = await loadLegacyClosedOrders(dateFilter)
  const revenue = receipts
    .reduce((sum, r) => sum.plus(r.productPart), new Prisma.Decimal(0))
    .plus(legacy.reduce((sum, o) => sum.plus(o.total), new Prisma.Decimal(0)))
    .toNumber()
  const orderCount = new Set(receipts.map((r) => r.orderId)).size + legacy.length
  return { total: revenue, received: revenue, pending: 0, paymentCount: orderCount }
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
    const [courts, bar, rentals, manual] = await Promise.all([
      getCourtsSummary(startDate, endDate),
      getBarRevenueSummary(startDate, endDate),
      getRentalRevenueSummary(startDate, endDate),
      loadManualIncome(startDate, endDate),
    ])
    // Receitas adicionais lançadas à mão entram só em "Tudo".
    const manualTotal = manual.reduce((sum, m) => sum.plus(m.amount), new Prisma.Decimal(0))
    return {
      total: new Prisma.Decimal(courts.total).plus(bar.total).plus(rentals.total).plus(manualTotal).toNumber(),
      received: new Prisma.Decimal(courts.received).plus(bar.received).plus(rentals.received).plus(manualTotal).toNumber(),
      pending: new Prisma.Decimal(courts.pending).plus(rentals.pending).toNumber(),
      paymentCount: courts.paymentCount + bar.paymentCount + rentals.paymentCount + manual.length,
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

  // Comandas: a vaga do rotativo soma em Quadras, o consumo em Bar.
  if (source === 'courts' || source === 'bar' || source === 'all') {
    const range = { gte: start, lt: endExclusive }
    const receipts = await loadBarReceipts(range)
    for (const r of receipts) {
      const part = source === 'courts' ? r.servicePart : source === 'bar' ? r.productPart : r.amount
      if (part <= 0) continue
      const key = r.createdAt.toISOString().slice(0, 10)
      dailyMap.set(key, (dailyMap.get(key) ?? new Prisma.Decimal(0)).plus(part))
    }
    if (source !== 'courts') {
      for (const o of await loadLegacyClosedOrders(range)) {
        const key = o.createdAt.toISOString().slice(0, 10)
        dailyMap.set(key, (dailyMap.get(key) ?? new Prisma.Decimal(0)).plus(o.total))
      }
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

  if (source === 'all') {
    const fmt = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
    for (const m of await loadManualIncome(fmt(start), fmt(end))) {
      dailyMap.set(m.date, (dailyMap.get(m.date) ?? new Prisma.Decimal(0)).plus(m.amount))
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
  // Vagas do rotativo recebidas (comandas dos participantes) na quadra da sessão.
  for (const r of await loadBarReceipts(dateFilter)) {
    if (r.servicePart <= 0 || !r.court) continue
    const existing = courtMap.get(r.court.id) ?? { name: r.court.name, revenue: new Prisma.Decimal(0), count: 0 }
    existing.revenue = existing.revenue.plus(r.servicePart)
    existing.count += 1
    courtMap.set(r.court.id, existing)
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
    id: string; date: string; type: 'court' | 'bar' | 'rental' | 'other'; customerName: string;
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
  // Recebimentos de comanda: a parte da vaga do rotativo entra como Quadra,
  // o consumo como Bar (um recebimento pode gerar as duas linhas).
  if (source === 'courts' || source === 'bar' || source === 'all') {
    for (const r of await loadBarReceipts(dateFilter)) {
      const date = r.createdAt.toISOString().slice(0, 10)
      if (r.servicePart > 0 && source !== 'bar') {
        transactions.push({
          id: `${r.id}:service`,
          date,
          type: 'court',
          customerName: r.customerName,
          description: `${r.serviceLabel ?? 'Rotativo'} · Comanda #${r.orderNumber}`,
          amount: r.servicePart,
          method: r.paymentMethod,
        })
      }
      if (r.productPart > 0 && source !== 'courts') {
        transactions.push({
          id: r.id,
          date,
          type: 'bar',
          customerName: r.customerName,
          description: `Comanda #${r.orderNumber}`,
          amount: r.productPart,
          method: r.paymentMethod,
        })
      }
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

  // Receitas adicionais (lançamento manual) — só em "Tudo".
  if (source === 'all') {
    for (const m of await loadManualIncome(startDate, endDate)) {
      transactions.push({
        id: m.id,
        date: m.date,
        type: 'other',
        customerName: '—',
        description: m.description,
        amount: m.amount,
        method: m.method ?? 'OTHER',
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
  // Comandas: vaga do rotativo conta em Quadras, consumo em Bar.
  if (source === 'courts' || source === 'bar' || source === 'all') {
    for (const r of await loadBarReceipts(dateFilter)) {
      const part = source === 'courts' ? r.servicePart : source === 'bar' ? r.productPart : r.amount
      if (part > 0) add(r.paymentMethod, new Prisma.Decimal(part))
    }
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

  if (source === 'all') {
    for (const m of await loadManualIncome(startDate, endDate)) add(m.method ?? 'OTHER', new Prisma.Decimal(m.amount))
  }

  return Array.from(methodMap.entries()).map(([method, data]) => ({ method, revenue: data.revenue.toNumber(), count: data.count }))
}
