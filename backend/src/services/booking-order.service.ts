import { prisma } from '../config/database'
import { tenantStore } from '../config/tenant-context'
import { findOrCreateClientByPhone } from './client.service'
import { createServiceOrder } from './bar.service'
import { todayInBrazil } from './rotating.service'

// ─── Comanda do agendamento ──────────────────────────────────────────────────
// Todo agendamento comum (manual ou pelo link público) gera sozinho UMA comanda
// com o valor da quadra (BarOrder.serviceAmount), aberta no dia do horário —
// igual ao rotativo. O cliente consome no bar na mesma comanda e paga tudo junto.
//
// Rateio: o dono pode dividir o valor entre N pessoas (nome de cada uma). Cada
// pessoa vira um BookingParticipant com a parte dela e a própria comanda; o
// agendamento deixa de ter comanda única (Booking.orderId fica vazio).
//
// Não entra aqui: mensalista (cobrado pela mensalidade), rotativo (já tem o
// próprio fluxo) e agendamento que já tem pagamento registrado (Payment) —
// senão a quadra seria cobrada duas vezes.

function err(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode })
}

// Divide o valor em partes iguais, em centavos; os centavos que sobram vão um a
// um para as primeiras pessoas (soma sempre igual ao total).
export function splitShares(totalCents: number, people: number): number[] {
  if (people < 1) return []
  const base = Math.floor(totalCents / people)
  const extra = totalCents - base * people
  return Array.from({ length: people }, (_, i) => base + (i < extra ? 1 : 0))
}

const toCents = (v: number) => Math.round(v * 100)

export interface SplitPerson {
  name: string
  phone?: string | null
}

type BookingWithParts = NonNullable<Awaited<ReturnType<typeof loadBooking>>>

async function loadBooking(id: string) {
  return prisma.booking.findUnique({
    where: { id },
    include: {
      court: { select: { name: true } },
      payment: true,
      participants: { orderBy: { createdAt: 'asc' } },
    },
  })
}

// Só agendamento comum, confirmado e sem pagamento avulso cobra pela comanda.
function billsByOrder(b: BookingWithParts): boolean {
  return !b.rotating && b.source !== 'RENTAL' && b.status === 'CONFIRMED' && !b.payment
}

function hasOpenedOrder(b: BookingWithParts): boolean {
  return !!b.orderId || b.participants.some((p) => !!p.orderId)
}

// Define (ou refaz) o rateio do valor da quadra entre as pessoas.
export async function setBookingSplit(bookingId: string, people: SplitPerson[]) {
  const booking = await loadBooking(bookingId)
  if (!booking) throw err('Agendamento não encontrado', 404)
  if (booking.rotating) throw err('Rotativo já tem o valor por pessoa', 409)
  if (booking.source === 'RENTAL') throw err('Mensalista é cobrado pela mensalidade', 409)
  if (booking.status !== 'CONFIRMED') throw err('Só é possível dividir um agendamento confirmado', 409)
  if (booking.payment) throw err('Este agendamento já tem pagamento registrado', 409)
  if (hasOpenedOrder(booking)) throw err('A comanda já foi aberta — não dá mais para dividir', 409)

  const clean = people.map((p) => ({ name: p.name.trim(), phone: p.phone?.trim() || null })).filter((p) => p.name)
  if (clean.length < 2) throw err('Informe ao menos 2 pessoas para dividir', 400)
  if (clean.length > 50) throw err('No máximo 50 pessoas', 400)

  const shares = splitShares(toCents(Number(booking.totalPrice)), clean.length)

  const clientIds: (string | null)[] = []
  for (const p of clean) {
    let clientId: string | null = null
    if (p.phone) {
      try {
        clientId = await findOrCreateClientByPhone(booking.tenantId, p.phone, p.name)
      } catch (e) {
        console.error('[Rateio] Erro ao vincular cliente pelo telefone:', e)
      }
    }
    clientIds.push(clientId)
  }

  await prisma.$transaction(async (tx) => {
    await tx.bookingParticipant.deleteMany({ where: { bookingId } })
    for (let i = 0; i < clean.length; i++) {
      await tx.bookingParticipant.create({
        data: {
          ...(booking.tenantId ? { tenantId: booking.tenantId } : {}),
          ...(booking.unitId ? { unitId: booking.unitId } : {}),
          bookingId,
          name: clean[i].name,
          phone: clean[i].phone,
          clientId: clientIds[i],
          price: shares[i] / 100,
        },
      })
    }
  })

  // Horário de hoje: as comandas já abrem agora.
  if (booking.date.toISOString().slice(0, 10) === todayInBrazil()) await openOrdersForBooking(bookingId)
}

// Desfaz o rateio (volta a uma comanda só, em nome de quem agendou).
export async function clearBookingSplit(bookingId: string) {
  const booking = await loadBooking(bookingId)
  if (!booking) throw err('Agendamento não encontrado', 404)
  if (booking.participants.some((p) => p.orderId)) throw err('As comandas já foram abertas — não dá mais para desfazer a divisão', 409)
  await prisma.bookingParticipant.deleteMany({ where: { bookingId } })
  if (booking.date.toISOString().slice(0, 10) === todayInBrazil()) await openOrdersForBooking(bookingId)
}

// Mudou o valor da quadra: antes da comanda abrir o rateio é recalculado; depois
// que abriu o valor já está lançado na comanda (ajuste lá, com acréscimo/desconto).
export function assertPriceEditable(booking: { orderId: string | null; participants: { orderId: string | null }[] }) {
  if (booking.orderId || booking.participants.some((p) => p.orderId)) {
    throw err('O valor da quadra já está lançado na comanda — ajuste na comanda (acréscimo/desconto)', 409)
  }
}

export async function resyncShares(bookingId: string) {
  const booking = await loadBooking(bookingId)
  if (!booking || booking.participants.length === 0 || hasOpenedOrder(booking)) return
  const shares = splitShares(toCents(Number(booking.totalPrice)), booking.participants.length)
  await prisma.$transaction(
    booking.participants.map((p, i) => prisma.bookingParticipant.update({ where: { id: p.id }, data: { price: shares[i] / 100 } })),
  )
}

// Abre a(s) comanda(s) do agendamento que ainda não têm uma. Roda no contexto da
// arena/unidade dele (numeração automática e filtro por arena, como numa requisição).
export async function openOrdersForBooking(bookingId: string) {
  const booking = await loadBooking(bookingId)
  if (!booking || !billsByOrder(booking)) return
  const label = `Quadra · ${booking.court.name} · ${booking.startTime}–${booking.endTime}`

  await tenantStore.run({ tenantId: booking.tenantId, unitId: booking.unitId, user: null }, async () => {
    if (booking.participants.length > 0) {
      for (const p of booking.participants.filter((x) => !x.orderId)) {
        const order = await createServiceOrder({
          customerName: p.name,
          clientId: p.clientId,
          serviceAmount: Number(p.price),
          serviceLabel: label,
          notes: `Rateio da quadra — agendado por ${booking.customerName}`,
        })
        // Se outra execução abriu a comanda dela antes, descarta a duplicada.
        const claimed = await prisma.bookingParticipant.updateMany({ where: { id: p.id, orderId: null }, data: { orderId: order.id } })
        if (claimed.count === 0) await prisma.barOrder.update({ where: { id: order.id }, data: { status: 'CANCELLED' } })
      }
      return
    }
    if (booking.orderId || Number(booking.totalPrice) <= 0) return
    const order = await createServiceOrder({
      customerName: booking.customerName,
      clientId: booking.clientId,
      serviceAmount: Number(booking.totalPrice),
      serviceLabel: label,
      notes: null,
    })
    const claimed = await prisma.booking.updateMany({ where: { id: booking.id, orderId: null }, data: { orderId: order.id } })
    if (claimed.count === 0) await prisma.barOrder.update({ where: { id: order.id }, data: { status: 'CANCELLED' } })
  })
}

// Agendamento cancelado / não compareceu / excluído: cancela as comandas que
// ninguém mexeu (abertas, sem consumo nem recebimento). As com consumo ou
// pagamento ficam para o dono resolver na comanda.
export async function cancelUntouchedOrders(bookingId: string) {
  const booking = await loadBooking(bookingId)
  if (!booking || booking.rotating) return
  const ids = [booking.orderId, ...booking.participants.map((p) => p.orderId)].filter((x): x is string => !!x)
  if (ids.length === 0) return
  const orders = await prisma.barOrder.findMany({
    where: { id: { in: ids }, status: 'OPEN' },
    select: { id: true, paidAmount: true, _count: { select: { items: true } } },
  })
  const untouched = orders.filter((o) => Number(o.paidAmount) === 0 && o._count.items === 0).map((o) => o.id)
  if (untouched.length === 0) return
  await prisma.$transaction([
    prisma.barOrder.updateMany({ where: { id: { in: untouched } }, data: { status: 'CANCELLED' } }),
    // Solta o vínculo: se o agendamento for reativado, a comanda é gerada de novo.
    prisma.booking.updateMany({ where: { id: bookingId, orderId: { in: untouched } }, data: { orderId: null } }),
    prisma.bookingParticipant.updateMany({ where: { bookingId, orderId: { in: untouched } }, data: { orderId: null } }),
  ])
}

// Agendador: no dia do horário, abre as comandas dos agendamentos comuns.
export async function openTodayBookingOrders(): Promise<number> {
  const today = new Date(todayInBrazil() + 'T00:00:00')
  const bookings = await prisma.booking.findMany({
    where: {
      rotating: false,
      source: { not: 'RENTAL' },
      status: 'CONFIRMED',
      date: today,
      payment: { is: null },
      OR: [{ orderId: null, participants: { none: {} } }, { participants: { some: { orderId: null } } }],
    },
    select: { id: true },
  })
  for (const b of bookings) {
    try {
      await openOrdersForBooking(b.id)
    } catch (e) {
      console.error(`[Comanda da quadra] Erro ao abrir comanda do agendamento ${b.id}:`, e)
    }
  }
  return bookings.length
}

export function startBookingOrdersScheduler(): void {
  const run = () => openTodayBookingOrders().catch((e) => console.error('[Comanda da quadra] Erro no loop:', e))
  run()
  setInterval(run, 5 * 60 * 1000)
  console.log('[Comanda da quadra] Agendador de comandas dos agendamentos iniciado (a cada 5 min)')
}
