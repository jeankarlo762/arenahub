import { prisma } from '../config/database'
import { subtractBusinessDays, formatDateBR } from '../utils/date'
import { sendMessage as sendWhatsApp } from './whatsapp.service'

// Cobrança automática de mensalista (link público): vencimento = 2 dias
// úteis antes da PRÓXIMA ocorrência ainda não paga. Sem pagamento até lá, o
// horário fica liberado pra reserva avulsa (releasedAt em RentalPayment,
// consultado por rental.service.ts/hasBlockingRentalConflict e
// court.service.ts/getCourtAvailability) — todas as ocorrências restantes do
// período ficam livres, não só a próxima, até o pagamento confirmar. Se
// passar 1 dia útil antes da ocorrência ainda sem pagar, reenvia o boleto
// pro segundo contato como escalonamento.

// Primeira data (>= `from`) dentro de [periodStart, periodEnd] que bate com
// algum dos dias da semana do mensalista — null se não sobra nenhuma.
export function nextOccurrenceDate(periodStart: Date, periodEnd: Date, weekdays: number[], from: Date): Date | null {
  const cur = new Date(Math.max(periodStart.getTime(), from.getTime()))
  cur.setHours(0, 0, 0, 0)
  const end = new Date(periodEnd)
  end.setHours(0, 0, 0, 0)
  while (cur <= end) {
    if (weekdays.includes(cur.getDay())) return new Date(cur)
    cur.setDate(cur.getDate() + 1)
  }
  return null
}

// Decide se uma cobrança pendente deve ser liberada agora. Regra: 2 dias
// úteis antes da próxima ocorrência (`next`), MAS nunca antes de 1 dia
// inteiro desde que a cobrança foi criada (`createdAt`) — sem esse piso, um
// mensalista cadastrado em cima da hora (ocorrência a menos de 2 dias úteis
// de distância) tinha o horário liberado minutos depois do cadastro, no
// próximo ciclo do agendador, sem nenhuma chance real de pagar.
export function shouldReleaseNow(next: Date, createdAt: Date, today: Date, now: Date): boolean {
  const dueAt = subtractBusinessDays(next, 2)
  const earliestRelease = new Date(createdAt.getTime() + 24 * 60 * 60 * 1000)
  return today >= dueAt && now >= earliestRelease
}

async function runRentalBillingCheck(): Promise<void> {
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const pending = await prisma.rentalPayment.findMany({
    where: { status: 'PENDING', periodEnd: { gte: today } },
    include: {
      rental: {
        select: { id: true, tenantId: true, active: true, weekdays: true, clientName: true, contactName2: true, clientPhone2: true },
      },
    },
  })

  for (const rp of pending) {
    if (!rp.rental.active || !rp.periodStart || !rp.periodEnd) continue

    try {
      let weekdays: number[] = []
      try {
        weekdays = JSON.parse(rp.rental.weekdays)
      } catch {
        continue
      }

      const next = nextOccurrenceDate(rp.periodStart, rp.periodEnd, weekdays, today)
      if (!next) continue // período não tem mais ocorrência futura

      const dueAt = subtractBusinessDays(next, 2)
      const escalateAt = subtractBusinessDays(next, 1)
      const now = new Date()

      let justReleased = false
      if (!rp.releasedAt && shouldReleaseNow(next, rp.createdAt, today, now)) {
        await prisma.rentalPayment.update({ where: { id: rp.id }, data: { releasedAt: new Date() } })
        justReleased = true
        console.log(`[Mensalista] Cobrança ${rp.id} vencida sem pagamento — horário liberado a partir de ${formatDateBR(next)}`)
      }

      if (!rp.boletoSecondSentAt && rp.invoiceUrl && rp.rental.clientPhone2 && rp.rental.tenantId && today >= escalateAt) {
        const saudacao = rp.rental.contactName2 ? `Olá, ${rp.rental.contactName2}!` : 'Olá!'
        const released = !!rp.releasedAt || justReleased
        const statusMsg = released
          ? `o horário de ${formatDateBR(next)} já foi liberado pra outra reserva`
          : `o horário de ${formatDateBR(next)} será liberado em breve pra outra reserva se o pagamento não for feito`
        const message = `${saudacao} A mensalidade de ${rp.rental.clientName} (vencimento ${formatDateBR(dueAt)}) ainda não foi paga e ${statusMsg}. Segue o link de pagamento: ${rp.invoiceUrl}`
        try {
          await sendWhatsApp(rp.rental.tenantId, rp.rental.clientPhone2, message)
        } catch (err) {
          console.error('[Mensalista] Erro ao reenviar boleto pro segundo contato:', err)
        }
        await prisma.rentalPayment.update({ where: { id: rp.id }, data: { boletoSecondSentAt: new Date() } })
      }
    } catch (err) {
      console.error('[Mensalista] Erro ao processar cobrança:', rp.id, err)
    }
  }
}

export function startRentalBillingScheduler(): void {
  // Roda a cada 30 minutos — a janela de negócio é em dias, não precisa de
  // granularidade maior.
  setInterval(() => {
    runRentalBillingCheck().catch((err) => console.error('[Mensalista] Erro no loop de cobrança:', err))
  }, 30 * 60 * 1000)
  console.log('[Mensalista] Agendador de cobrança de mensalista iniciado (a cada 30 min)')
}
