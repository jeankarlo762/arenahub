import { prisma } from '../shared/config/database'
import { tenantStore } from '../shared/config/tenant-context'
import { findOrCreateClientByPhone } from './client.service'
import { openOrdersForSession, rotatingLabel, todayInBrazil } from './rotating.service'
import { chargeIntoOrder, releaseCharge } from './order-charge.service'

// ─── Comanda do agendamento ──────────────────────────────────────────────────
// Todo agendamento comum (manual ou pelo link público) gera sozinho UMA comanda
// com o valor da quadra (BarOrder.serviceAmount), aberta no dia do horário —
// igual ao rotativo. O cliente consome no bar na mesma comanda e paga tudo junto.
//
// Rateio: o dono pode dividir o valor entre N pessoas (nome de cada uma). Cada
// pessoa vira um BookingParticipant com a parte dela e a própria comanda; o
// agendamento deixa de ter comanda única (Booking.orderId fica vazio). Dá para
// dividir (ou refazer) mesmo com a comanda aberta, enquanto nada foi pago nela.
//
// Não entra aqui: mensalista (cobrado pela mensalidade), rotativo (abre a comanda
// de cada pessoa em rotating.service, com a mesma regra) e agendamento que já tem
// pagamento registrado (Payment) — senão a quadra seria cobrada duas vezes.
//
// Comanda unificada (order-charge.service): se o cliente já tem uma comanda ABERTA
// (ex.: consumindo no bar), o valor da quadra entra NELA em vez de abrir outra. Se
// o agendamento for cancelado depois, o valor da quadra sai dessa comanda.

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

function linkedOrderIds(b: { orderId: string | null; participants: { orderId: string | null }[] }): string[] {
  return [b.orderId, ...b.participants.map((p) => p.orderId)].filter((id): id is string => !!id)
}

const isToday = (b: { date: Date }) => b.date.toISOString().slice(0, 10) === todayInBrazil()

// A comanda da quadra já nasce aberta junto com o agendamento (agendador do dia
// ou "Abrir comanda agora"), então estar ABERTA não impede dividir: o valor sai
// da(s) comanda(s) atual(is) e entra na de cada pessoa. Só trava quando alguma
// comanda vinculada já recebeu pagamento ou já foi fechada — aí a divisão
// mexeria em dinheiro recebido e o ajuste é feito na própria comanda.
export function splitBlockReason(orders: { status: string; paidAmount: number }[]): string | null {
  if (orders.some((o) => o.status === 'CLOSED')) return 'A comanda já foi fechada — não dá mais para dividir'
  if (orders.some((o) => o.paidAmount > 0)) return 'A comanda já tem pagamento registrado — não dá mais para dividir'
  return null
}

async function assertSplitEditable(booking: BookingWithParts) {
  if (booking.payment) throw err('Este agendamento já tem pagamento registrado', 409)
  const ids = linkedOrderIds(booking)
  if (ids.length === 0) return
  const orders = await prisma.barOrder.findMany({ where: { id: { in: ids } }, select: { status: true, paidAmount: true } })
  const reason = splitBlockReason(orders.map((o) => ({ status: o.status, paidAmount: Number(o.paidAmount) })))
  if (reason) throw err(reason, 409)
}

// Tira o valor da quadra das comandas já abertas (sem pagamento, ver
// assertSplitEditable) e solta os vínculos, para o rateio ser lançado de novo.
async function releaseOpenedCharges(bookingId: string) {
  await cancelUntouchedOrders(bookingId)
  const after = await loadBooking(bookingId)
  if (!after) throw err('Agendamento não encontrado', 404)
  const ids = linkedOrderIds(after)
  if (ids.length === 0) return
  // Vínculo com comanda cancelada não cobra nada: só limpa.
  const stillOpen = await prisma.barOrder.count({ where: { id: { in: ids }, status: { not: 'CANCELLED' } } })
  if (stillOpen > 0) throw err('Não foi possível tirar o valor da quadra da comanda — ajuste direto na comanda', 409)
  await prisma.$transaction([
    prisma.booking.updateMany({ where: { id: bookingId, orderId: { not: null } }, data: { orderId: null } }),
    prisma.bookingParticipant.updateMany({ where: { bookingId, orderId: { not: null } }, data: { orderId: null } }),
  ])
}

// Define (ou refaz) o rateio do valor da quadra entre as pessoas.
export async function setBookingSplit(bookingId: string, people: SplitPerson[]) {
  const booking = await loadBooking(bookingId)
  if (!booking) throw err('Agendamento não encontrado', 404)
  if (booking.rotating) throw err('Rotativo já tem o valor por pessoa', 409)
  if (booking.source === 'RENTAL') throw err('Mensalista é cobrado pela mensalidade', 409)
  if (booking.status !== 'CONFIRMED') throw err('Só é possível dividir um agendamento confirmado', 409)
  await assertSplitEditable(booking)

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

  const wasOpened = hasOpenedOrder(booking)
  if (wasOpened) await releaseOpenedCharges(bookingId)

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

  // Comanda já estava aberta (ou o horário é hoje): a de cada pessoa abre agora.
  if (wasOpened || isToday(booking)) await openOrdersForBooking(bookingId)
}

// Desfaz o rateio (volta a uma comanda só, em nome de quem agendou).
export async function clearBookingSplit(bookingId: string) {
  const booking = await loadBooking(bookingId)
  if (!booking) throw err('Agendamento não encontrado', 404)
  if (booking.participants.length === 0) return
  await assertSplitEditable(booking)
  const wasOpened = hasOpenedOrder(booking)
  if (wasOpened) await releaseOpenedCharges(bookingId)
  await prisma.bookingParticipant.deleteMany({ where: { bookingId } })
  if (wasOpened || isToday(booking)) await openOrdersForBooking(bookingId)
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
      // Rateio: a parte de cada pessoa entra na comanda aberta dela, ou numa nova.
      for (const p of booking.participants.filter((x) => !x.orderId)) {
        await chargeIntoOrder({
          clientId: p.clientId,
          customerName: p.name,
          amount: Number(p.price),
          label,
          notes: `Rateio da quadra — agendado por ${booking.customerName}`,
          claim: (tx, orderId) => tx.bookingParticipant.updateMany({ where: { id: p.id, orderId: null }, data: { orderId } }),
        })
      }
      return
    }
    if (booking.orderId || Number(booking.totalPrice) <= 0) return
    // Cliente com comanda aberta (ex.: já consumindo no bar): a quadra entra nela.
    await chargeIntoOrder({
      clientId: booking.clientId,
      customerName: booking.customerName,
      amount: Number(booking.totalPrice),
      label,
      claim: (tx, orderId) => tx.booking.updateMany({ where: { id: booking.id, orderId: null }, data: { orderId } }),
    })
  })
}

// Abre a comanda agora (botão do detalhe do agendamento), sem esperar o dia do
// horário: entra na comanda aberta do cliente, se houver, ou abre uma nova.
// No rotativo, abre a de cada pessoa inscrita.
export async function openBookingOrderNow(bookingId: string) {
  const booking = await loadBooking(bookingId)
  if (!booking) throw err('Agendamento não encontrado', 404)
  if (booking.source === 'RENTAL') throw err('Mensalista é cobrado pela mensalidade', 409)
  if (booking.status !== 'CONFIRMED') throw err('Só é possível abrir a comanda de um agendamento confirmado', 409)
  if (booking.payment) throw err('Este agendamento já tem pagamento registrado', 409)
  if (booking.rotating) {
    if (booking.participants.length === 0) throw err('Ninguém inscrito neste rotativo ainda', 409)
    await openOrdersForSession(bookingId)
    return
  }
  if (Number(booking.totalPrice) <= 0) throw err('Agendamento sem valor para lançar na comanda', 409)
  await openOrdersForBooking(bookingId)
}

// Agendamento (comum, rateio ou rotativo) cancelado / não compareceu / excluído:
// a cobrança da quadra sai de cada comanda. Comanda que só tinha a quadra e não
// recebeu nada é cancelada; comanda com consumo (ex.: a do bar do cliente) perde
// só o valor da quadra; se já recebeu mais do que sobraria, fica para o dono.
export async function cancelUntouchedOrders(bookingId: string) {
  const booking = await loadBooking(bookingId)
  if (!booking) return
  const label = booking.rotating ? rotatingLabel(booking) : `Quadra · ${booking.court.name} · ${booking.startTime}–${booking.endTime}`

  if (booking.orderId && booking.participants.length === 0) {
    // Solta o vínculo: se o agendamento for reativado, a quadra é lançada de novo.
    if (await releaseCharge(booking.orderId, Number(booking.totalPrice), label)) {
      await prisma.booking.updateMany({ where: { id: bookingId, orderId: booking.orderId }, data: { orderId: null } })
    }
    return
  }
  for (const p of booking.participants) {
    if (p.orderId && await releaseCharge(p.orderId, Number(p.price), label)) {
      await prisma.bookingParticipant.updateMany({ where: { id: p.id, orderId: p.orderId }, data: { orderId: null } })
    }
  }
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
