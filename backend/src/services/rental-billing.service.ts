import { prisma } from '../config/database'
import { subtractBusinessDays } from '../utils/date'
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
function nextOccurrenceDate(periodStart: Date, periodEnd: Date, weekdays: number[], from: Date): Date | null {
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

function fmtDateBR(date: Date): string {
  return date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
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

      if (!rp.releasedAt && today >= dueAt) {
        await prisma.rentalPayment.update({ where: { id: rp.id }, data: { releasedAt: new Date() } })
        console.log(`[Mensalista] Cobrança ${rp.id} vencida sem pagamento — horário liberado a partir de ${fmtDateBR(next)}`)
      }

      if (!rp.boletoSecondSentAt && rp.invoiceUrl && rp.rental.clientPhone2 && rp.rental.tenantId && today >= escalateAt) {
        const saudacao = rp.rental.contactName2 ? `Olá, ${rp.rental.contactName2}!` : 'Olá!'
        const message = `${saudacao} A mensalidade de ${rp.rental.clientName} (vencimento ${fmtDateBR(dueAt)}) ainda não foi paga e o horário de ${fmtDateBR(next)} pode ser liberado. Segue o link de pagamento: ${rp.invoiceUrl}`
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
