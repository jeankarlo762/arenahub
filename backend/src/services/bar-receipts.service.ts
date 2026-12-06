import { prisma } from '../shared/config/database'

// Recebimentos de comanda divididos entre SERVIÇO e PRODUTO.
//
// Uma comanda pode ter uma cobrança de serviço (BarOrder.serviceAmount — ex.:
// a vaga de um participante do rotativo ou o valor da quadra) além dos produtos do bar. No
// Financeiro, a parte do serviço conta como receita de QUADRA (agendamento) e
// só o consumo de produtos conta como BAR. Cada recebimento (BarTransaction)
// paga primeiro o serviço e depois os produtos, na ordem em que foi recebido.

const toCents = (v: number) => Math.round(v * 100)

// Quanto de um recebimento vai para o serviço, dado o que já foi recebido
// antes dele na mesma comanda. Valores em centavos.
export function allocateServiceCents(serviceCents: number, receivedBeforeCents: number, amountCents: number): number {
  const serviceLeft = Math.max(0, serviceCents - receivedBeforeCents)
  return Math.min(serviceLeft, Math.max(0, amountCents))
}

export interface BarReceipt {
  id: string
  createdAt: Date
  paymentMethod: string
  orderId: string
  orderNumber: number
  customerName: string
  serviceLabel: string | null
  amount: number
  servicePart: number // vai para Quadras (rotativo)
  productPart: number // vai para Bar
  // Quadra da sessão rotativa (quando a comanda é de um participante).
  court: { id: string; name: string } | null
}

export async function loadBarReceipts(dateFilter?: Record<string, Date>): Promise<BarReceipt[]> {
  const txs = await prisma.barTransaction.findMany({
    where: dateFilter ? { createdAt: dateFilter } : {},
    include: {
      order: {
        select: {
          id: true,
          number: true,
          customerName: true,
          serviceAmount: true,
          serviceLabel: true,
          transactions: { select: { id: true, amount: true, createdAt: true }, orderBy: { createdAt: 'asc' } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  })

  // Comandas com serviço → quadra da sessão rotativa (via participante).
  const serviceOrderIds = [...new Set(txs.filter((t) => Number(t.order.serviceAmount) > 0).map((t) => t.orderId))]
  const courtByOrder = new Map<string, { id: string; name: string }>()
  if (serviceOrderIds.length > 0) {
    const participants = await prisma.bookingParticipant.findMany({
      where: { orderId: { in: serviceOrderIds } },
      select: { orderId: true, booking: { select: { court: { select: { id: true, name: true } } } } },
    })
    for (const p of participants) if (p.orderId) courtByOrder.set(p.orderId, p.booking.court)
    // Agendamento comum com comanda única (sem rateio).
    const bookings = await prisma.booking.findMany({
      where: { orderId: { in: serviceOrderIds } },
      select: { orderId: true, court: { select: { id: true, name: true } } },
    })
    for (const b of bookings) if (b.orderId) courtByOrder.set(b.orderId, b.court)
  }

  return txs.map((t) => {
    const amountCents = toCents(Number(t.amount))
    let before = 0
    for (const other of t.order.transactions) {
      if (other.id === t.id) break
      before += toCents(Number(other.amount))
    }
    const serviceCents = allocateServiceCents(toCents(Number(t.order.serviceAmount)), before, amountCents)
    return {
      id: t.id,
      createdAt: t.createdAt,
      paymentMethod: t.paymentMethod,
      orderId: t.orderId,
      orderNumber: t.order.number,
      customerName: t.order.customerName,
      serviceLabel: t.order.serviceLabel,
      amount: amountCents / 100,
      servicePart: serviceCents / 100,
      productPart: (amountCents - serviceCents) / 100,
      court: courtByOrder.get(t.orderId) ?? null,
    }
  })
}

// Comandas antigas (antes dos recebimentos por transação) fechadas sem
// nenhum BarTransaction — contam inteiras como Bar pela data de criação.
export async function loadLegacyClosedOrders(dateFilter?: Record<string, Date>) {
  return prisma.barOrder.findMany({
    where: { status: 'CLOSED', transactions: { none: {} }, ...(dateFilter ? { createdAt: dateFilter } : {}) },
    select: { id: true, number: true, customerName: true, total: true, createdAt: true, paymentMethod: true },
  })
}
