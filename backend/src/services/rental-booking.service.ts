import { logger } from '../shared/config/logger'
import { prisma, Db } from '../shared/config/database'
import { timesOverlap } from '../shared/lib/date'
import { slotsForWeekday } from '../utils/rental-schedule'
import { withJobLock } from '../shared/lib/job-lock'

// Cada ocorrência de um mensalista (dia da semana × horário, dentro do período
// dele) vira um Booking real (source = 'RENTAL', rentalId preenchido) — assim
// ele aparece na agenda, no calendário e nos relatórios como qualquer reserva.
// As ocorrências são geradas só até HORIZON_DAYS à frente; o agendador
// (startRentalBookingScheduler) prolonga esse horizonte todo dia.
//
// Regras:
//  - O cadastro do mensalista é a fonte da verdade: mudou dia/horário/valor/
//    período ou desativou, as ocorrências futuras (ainda CONFIRMED) acompanham.
//  - Ocorrência cancelada, concluída ou marcada como falta NÃO é recriada nem
//    apagada — o histórico fica.
//  - Nenhum Payment é criado: a cobrança continua sendo a mensalidade
//    (RentalPayment), então a receita das quadras não conta em dobro.
//  - Datas que já têm outro agendamento no mesmo horário são puladas.

const HORIZON_DAYS = 120
const SYNC_INTERVAL_MS = 6 * 60 * 60 * 1000

interface RentalSlot {
  startTime: string
  endTime: string
  price?: number
  weekdays?: number[]
}

export interface SyncResult {
  created: number
  updated: number
  removed: number
  skipped: number
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function startOfToday(): Date {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

export async function syncRentalBookings(rentalId: string, db: Db = prisma): Promise<SyncResult> {
  const result: SyncResult = { created: 0, updated: 0, removed: 0, skipped: 0 }

  const rental = await db.rental.findFirst({ where: { id: rentalId } })
  if (!rental) return result

  let weekdays: number[] = []
  let slots: RentalSlot[] = []
  try {
    weekdays = JSON.parse(rental.weekdays)
    slots = JSON.parse(rental.slots)
  } catch {
    return result
  }

  const today = startOfToday()

  // Ocorrências que deveriam existir: chave "YYYY-MM-DD|HH:MM".
  const desired = new Map<string, { date: Date; slot: RentalSlot }>()
  if (rental.active && rental.courtId) {
    const first = rental.startDate > today ? new Date(rental.startDate) : new Date(today)
    const horizon = new Date(today)
    horizon.setDate(horizon.getDate() + HORIZON_DAYS)
    const last = rental.endDate && rental.endDate < horizon ? rental.endDate : horizon
    for (const cur = new Date(first); cur <= last; cur.setDate(cur.getDate() + 1)) {
      for (const slot of slotsForWeekday(weekdays, slots, cur.getDay())) desired.set(`${toDateStr(cur)}|${slot.startTime}`, { date: new Date(cur), slot })
    }
  }

  const existing = await db.booking.findMany({ where: { rentalId, date: { gte: today } } })
  const existingByKey = new Map(existing.map((b) => [`${toDateStr(b.date)}|${b.startTime}`, b]))

  // 1) Apaga ocorrências futuras que não valem mais (ainda CONFIRMED e sem pagamento).
  const staleIds = existing
    .filter((b) => b.status === 'CONFIRMED' && !desired.has(`${toDateStr(b.date)}|${b.startTime}`))
    .map((b) => b.id)
  if (staleIds.length > 0) {
    const { count } = await db.booking.deleteMany({ where: { id: { in: staleIds }, payment: { is: null } } })
    result.removed = count
  }

  // 2) Acompanha mudanças de valor/cliente/término nas que continuam valendo.
  for (const [key, { slot }] of desired) {
    const b = existingByKey.get(key)
    if (!b || b.status !== 'CONFIRMED') continue
    const price = slot.price ?? 0
    const phone = rental.clientPhone ?? ''
    if (
      Number(b.totalPrice) !== price ||
      b.endTime !== slot.endTime ||
      b.customerName !== rental.clientName ||
      b.customerPhone !== phone ||
      b.clientId !== (rental.clientId ?? null)
    ) {
      await db.booking.update({
        where: { id: b.id },
        data: { totalPrice: price, endTime: slot.endTime, customerName: rental.clientName, customerPhone: phone, clientId: rental.clientId ?? null },
      })
      result.updated++
    }
  }

  // 3) Cria as que faltam, pulando datas em que outro agendamento já ocupa o horário.
  const missing = [...desired.entries()].filter(([key]) => !existingByKey.has(key))
  if (missing.length > 0 && rental.courtId) {
    const others = await db.booking.findMany({
      where: {
        courtId: rental.courtId,
        status: { in: ['CONFIRMED', 'COMPLETED'] },
        date: { in: [...new Set(missing.map(([, v]) => v.date.getTime()))].map((t) => new Date(t)) },
      },
      select: { date: true, startTime: true, endTime: true, rentalId: true },
    })

    const rows = missing
      .filter(([, { date, slot }]) => {
        const clash = others.some(
          (o) =>
            o.rentalId !== rentalId &&
            toDateStr(o.date) === toDateStr(date) &&
            timesOverlap(slot.startTime, slot.endTime, o.startTime, o.endTime),
        )
        if (clash) result.skipped++
        return !clash
      })
      .map(([, { date, slot }]) => ({
        courtId: rental.courtId as string,
        clientId: rental.clientId ?? null,
        customerName: rental.clientName,
        customerPhone: rental.clientPhone ?? '',
        date,
        startTime: slot.startTime,
        endTime: slot.endTime,
        totalPrice: slot.price ?? 0,
        status: 'CONFIRMED',
        source: 'RENTAL',
        rentalId,
        notes: 'Mensalista',
        tenantId: rental.tenantId,
        unitId: rental.unitId,
      }))

    for (let i = 0; i < rows.length; i += 500) {
      const { count } = await db.booking.createMany({ data: rows.slice(i, i + 500) })
      result.created += count
    }
  }

  return result
}

// Ao excluir o mensalista: remove as ocorrências futuras que ainda estão só
// "confirmadas". As passadas ficam no histórico (o vínculo vira null).
export async function removeFutureRentalBookings(rentalId: string, db: Db = prisma): Promise<number> {
  const { count } = await db.booking.deleteMany({
    where: { rentalId, date: { gte: startOfToday() }, status: 'CONFIRMED', payment: { is: null } },
  })
  return count
}

// Roda em todos os tenants (sem contexto de tenant): prolonga o horizonte dos
// mensalistas ativos e, na primeira execução após o deploy, gera as ocorrências
// dos mensalistas que já existiam.
export async function syncAllActiveRentals(): Promise<void> {
  const rentals = await prisma.rental.findMany({ where: { active: true }, select: { id: true } })
  let created = 0
  let skipped = 0
  for (const r of rentals) {
    try {
      const res = await syncRentalBookings(r.id)
      created += res.created
      skipped += res.skipped
    } catch (err) {
      logger.error({ err }, `[Mensalistas] Erro ao sincronizar ${r.id}`)
    }
  }
  logger.info(`[Mensalistas] Sincronização: ${rentals.length} mensalista(s), ${created} agendamento(s) criado(s), ${skipped} pulado(s) por conflito`)
}

export function startRentalBookingScheduler(): void {
  const run = () => withJobLock('mensalistas', syncAllActiveRentals).catch((err) => logger.error({ err }, '[Mensalistas] Erro no agendador'))
  setTimeout(run, 15_000) // logo após o boot (gera as ocorrências dos já cadastrados)
  setInterval(run, SYNC_INTERVAL_MS)
  logger.info('[Mensalistas] Agendador de ocorrências iniciado (a cada 6h)')
}
