import { logger } from '../shared/config/logger'
import { prisma } from '../shared/config/database'
import { tenantStore } from '../shared/config/tenant-context'
import { timeToMinutes, closingTimeToMinutes } from '../shared/lib/date'
import { getShiftsForCourt, ShiftDTO } from './shift.service'
import { getDayHours } from './business-hours.service'
import { findOrCreateClientByPhone } from './client.service'
import { chargeIntoOrder, releaseCharge } from './order-charge.service'
import { withJobLock } from '../shared/lib/job-lock'

// ─── Rotativo ────────────────────────────────────────────────────────────────
// Faixa rotativa (CourtBand.rotating): a faixa inteira é UMA sessão, com valor
// por pessoa e limite de vagas. A sessão é um único Booking (rotating=true)
// que ocupa a quadra na faixa; quem se inscreve vira BookingParticipant e
// pode levar amigos só com o nome. Cada participante ganha a própria comanda
// (valor da vaga + o que consumir), aberta automaticamente no dia do horário.

// Data de hoje no fuso da arena (Brasil) no mesmo formato gravado em
// Booking.date ("AAAA-MM-DD" à meia-noite).
export function todayInBrazil(now = new Date()): string {
  return now.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
}

// Quantas vagas ainda cabem (null = sem limite) e se o pedido cabe.
export function checkCapacity(capacity: number | null, taken: number, requested: number): { ok: true } | { ok: false; message: string } {
  if (capacity === null) return { ok: true }
  const left = Math.max(0, capacity - taken)
  if (left === 0) return { ok: false, message: 'Esgotado' }
  if (requested > left) return { ok: false, message: `Restam só ${left} vaga${left === 1 ? '' : 's'} neste horário` }
  return { ok: true }
}

export interface JoinRotatingInput {
  tenantId: string
  courtId: string
  date: string // AAAA-MM-DD
  startTime: string // início da faixa rotativa
  customerName: string
  customerPhone?: string | null
  // Amigos inscritos junto — só o nome.
  friends: string[]
  source: 'PUBLIC' | 'MANUAL'
}

function err(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode })
}

async function findRotatingBand(court: { id: string; tenantId: string | null; enabledShiftKeys: string }, startTime: string): Promise<ShiftDTO> {
  const shifts = await getShiftsForCourt(court)
  const band = shifts.find((s) => s.rotating && s.startTime === startTime)
  if (!band) throw err('Este horário não é rotativo', 400)
  return band
}

export async function joinRotatingSession(input: JoinRotatingInput) {
  const court = await prisma.court.findFirst({ where: { id: input.courtId, tenantId: input.tenantId, active: true, deletedAt: null } })
  if (!court) throw err('Quadra não encontrada', 404)
  if (input.date < todayInBrazil()) throw err('Não é possível se inscrever em uma data passada', 400)

  const band = await findRotatingBand(court, input.startTime)
  const bookingDate = new Date(input.date + 'T00:00:00')
  const hours = await getDayHours(input.tenantId, bookingDate.getDay(), court)
  if (!hours.active) throw err('Quadra fechada neste dia', 400)

  const friends = input.friends.map((f) => f.trim()).filter(Boolean)
  const requested = 1 + friends.length
  const price = band.price ?? Number(court.pricePerSlot ?? 0)

  // Vincula quem se inscreveu a um cliente pelo telefone (best-effort).
  let clientId: string | null = null
  if (input.customerPhone) {
    try {
      clientId = await findOrCreateClientByPhone(input.tenantId, input.customerPhone, input.customerName)
    } catch (e) {
      logger.error({ err: e }, '[Rotativo] Erro ao vincular cliente pelo telefone')
    }
  }

  const unitId = court.unitId ?? null
  const result = await prisma.$transaction(async (tx) => {
    // Uma inscrição por vez por sessão — o limite de vagas não estoura com
    // duas pessoas se inscrevendo ao mesmo tempo.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`rotating:${court.id}:${input.date}:${band.startTime}`}))`

    const startMin = timeToMinutes(band.startTime)
    const endMin = closingTimeToMinutes(band.endTime)
    const dayBookings = await tx.booking.findMany({
      where: { courtId: court.id, tenantId: input.tenantId, date: bookingDate, status: { in: ['CONFIRMED', 'COMPLETED'] } },
      select: { id: true, rotating: true, startTime: true, endTime: true, capacity: true, _count: { select: { participants: true } } },
    })
    if (dayBookings.some((b) => !b.rotating && timeToMinutes(b.startTime) < endMin && closingTimeToMinutes(b.endTime) > startMin)) {
      throw err('A quadra já está reservada neste horário', 409)
    }

    let session = dayBookings.find((b) => b.rotating && b.startTime === band.startTime) ?? null
    const capacity = session ? session.capacity : band.capacity
    const check = checkCapacity(capacity, session?._count.participants ?? 0, requested)
    if (!check.ok) throw err(check.message, 409)

    if (!session) {
      const created = await tx.booking.create({
        data: {
          tenantId: input.tenantId,
          ...(unitId ? { unitId } : {}),
          courtId: court.id,
          customerName: `Rotativo · ${band.name}`,
          customerPhone: '',
          date: bookingDate,
          startTime: band.startTime,
          endTime: band.endTime,
          totalPrice: 0,
          source: input.source,
          premium: band.premium,
          periodLabel: band.name,
          rotating: true,
          capacity: band.capacity,
        },
      })
      session = { id: created.id, rotating: true, startTime: created.startTime, endTime: created.endTime, capacity: created.capacity, _count: { participants: 0 } }
    }

    const base = { tenantId: input.tenantId, ...(unitId ? { unitId } : {}), bookingId: session.id, price }
    await tx.bookingParticipant.create({
      data: { ...base, name: input.customerName.trim(), phone: input.customerPhone || null, clientId },
    })
    for (const friend of friends) {
      await tx.bookingParticipant.create({
        data: { ...base, name: friend, bookedByName: input.customerName.trim(), bookedByPhone: input.customerPhone || null },
      })
    }
    const total = await tx.bookingParticipant.aggregate({ where: { bookingId: session.id }, _sum: { price: true } })
    await tx.booking.update({ where: { id: session.id }, data: { totalPrice: total._sum.price ?? 0 } })
    return { bookingId: session.id }
  })

  // Inscrição feita no próprio dia: a comanda já abre agora.
  if (input.date === todayInBrazil()) await openOrdersForSession(result.bookingId)

  return {
    bookingId: result.bookingId,
    court: { id: court.id, name: court.name },
    band: { name: band.name, startTime: band.startTime, endTime: band.endTime },
    pricePerPerson: price,
    people: requested,
    total: price * requested,
  }
}

// Rótulo da cobrança da vaga na comanda (o mesmo na abertura e na retirada).
export function rotatingLabel(session: { court: { name: string }; startTime: string; endTime: string }): string {
  return `Rotativo · ${session.court.name} · ${session.startTime}–${session.endTime}`
}

// Remove um participante (agenda). A cobrança da vaga sai da comanda dele: a
// comanda que só tinha a vaga e nada recebido é cancelada; com consumo do bar,
// sai só o valor da vaga (mesma regra do agendamento comum, order-charge.service).
export async function removeParticipant(bookingId: string, participantId: string) {
  const participant = await prisma.bookingParticipant.findFirst({
    where: { id: participantId, bookingId },
    include: { booking: { select: { startTime: true, endTime: true, court: { select: { name: true } } } } },
  })
  if (!participant) throw err('Participante não encontrado', 404)
  if (participant.orderId) await releaseCharge(participant.orderId, Number(participant.price), rotatingLabel(participant.booking))
  await prisma.$transaction(async (tx) => {
    await tx.bookingParticipant.delete({ where: { id: participantId } })
    const total = await tx.bookingParticipant.aggregate({ where: { bookingId }, _sum: { price: true } })
    await tx.booking.update({ where: { id: bookingId }, data: { totalPrice: total._sum.price ?? 0 } })
  })
}

// Abre a comanda de cada participante da sessão que ainda não tem uma. Quem já
// tem comanda aberta (ex.: consumindo no bar) recebe a vaga nela. Roda dentro do
// contexto da arena/unidade da sessão (tenantStore), então a numeração automática
// e o filtro por arena funcionam como numa requisição.
export async function openOrdersForSession(bookingId: string) {
  const session = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { court: { select: { name: true } }, participants: { where: { orderId: null }, orderBy: { createdAt: 'asc' } } },
  })
  if (!session || !session.rotating || session.status !== 'CONFIRMED' || session.participants.length === 0) return
  const label = rotatingLabel(session)
  await tenantStore.run({ tenantId: session.tenantId, unitId: session.unitId, user: null }, async () => {
    for (const p of session.participants) {
      await chargeIntoOrder({
        clientId: p.clientId,
        customerName: p.name,
        amount: Number(p.price),
        label,
        notes: p.bookedByName ? `Inscrito por ${p.bookedByName}` : null,
        claim: (tx, orderId) => tx.bookingParticipant.updateMany({ where: { id: p.id, orderId: null }, data: { orderId } }),
      })
    }
  })
}

// Agendador: no dia do horário, abre as comandas dos participantes.
export async function openTodayRotatingOrders(): Promise<number> {
  const today = new Date(todayInBrazil() + 'T00:00:00')
  const sessions = await prisma.booking.findMany({
    where: { rotating: true, status: 'CONFIRMED', date: today, participants: { some: { orderId: null } } },
    select: { id: true },
  })
  for (const s of sessions) {
    try {
      await openOrdersForSession(s.id)
    } catch (e) {
      logger.error({ err: e }, `[Rotativo] Erro ao abrir comandas da sessão ${s.id}`)
    }
  }
  return sessions.length
}

export function startRotatingOrdersScheduler(): void {
  const run = () => withJobLock('comandas-rotativo', openTodayRotatingOrders).catch((e) => logger.error({ err: e }, '[Rotativo] Erro no loop'))
  run()
  setInterval(run, 5 * 60 * 1000)
  logger.info('[Rotativo] Agendador de comandas do rotativo iniciado (a cada 5 min)')
}
