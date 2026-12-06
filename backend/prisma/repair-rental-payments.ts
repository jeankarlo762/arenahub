// Reparo único das mensalidades de mensalistas já cadastrados.
//
// Antes, se o dia de pagamento caía antes do início do contrato (ex.: início
// dia 23, pagamento dia 5), a cobrança do primeiro mês (parcial) nunca era
// criada — o total do cadastro não batia com a soma das cobranças e esse mês
// não aparecia no Financeiro. Este script compara, para cada mensalista ATIVO,
// as cobranças esperadas com as existentes e cria só as que faltam.
//
//   npm run db:repair-rental-payments            -> só mostra o que faltaria (não grava)
//   npm run db:repair-rental-payments -- --apply -> cria as cobranças que faltam
//
// Seguro rodar mais de uma vez: só cria períodos que ainda não existem, e
// nunca altera ou apaga cobranças existentes (pagas ou pendentes).
import 'dotenv/config'
import { prisma } from '../src/shared/config/database'
import { computeRentalPayments } from '../src/services/rental.service'

const apply = process.argv.includes('--apply')

const pad = (n: number) => String(n).padStart(2, '0')
const ym = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
const ymd = (d: Date) => `${ym(d)}-${pad(d.getDate())}`
const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

async function main() {
  const rentals = await prisma.rental.findMany({ where: { active: true }, include: { payments: true } })
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  let rentalsAffected = 0
  let paymentsMissing = 0
  let amountMissing = 0

  for (const r of rentals) {
    let weekdays: number[] = []
    let slots: { price: number }[] = []
    try {
      weekdays = JSON.parse(r.weekdays)
      slots = JSON.parse(r.slots)
    } catch {
      continue
    }

    const planned = computeRentalPayments({
      weekdays,
      slots,
      startDate: ymd(r.startDate),
      endDate: r.endDate ? ymd(r.endDate) : undefined,
      paymentDay: r.paymentDay,
      paymentFrequency: r.paymentFrequency,
    })

    const daily = (r.paymentFrequency ?? 'MONTHLY') === 'DAILY'
    const key = (d: Date) => (daily ? ymd(d) : ym(d))
    const existing = new Set(r.payments.map((p) => key(p.periodStart ?? p.dueDate)))
    const missing = planned.filter((p) => !existing.has(key(p.periodStart)))
    if (missing.length === 0) continue

    rentalsAffected++
    paymentsMissing += missing.length
    const sum = missing.reduce((s, p) => s + p.amount, 0)
    amountMissing += sum
    const overdue = missing.filter((p) => p.dueDate < today).length
    console.log(
      `- ${r.clientName}: faltam ${missing.length} cobrança(s) = ${brl(sum)}` +
        ` (${missing.map((p) => `${ymd(p.dueDate)} ${brl(p.amount)}`).join(', ')})` +
        (overdue > 0 ? `  ⚠ ${overdue} já vencida(s)` : ''),
    )

    if (apply) {
      await prisma.rentalPayment.createMany({
        data: missing.map((p) => ({
          rentalId: r.id,
          dueDate: p.dueDate,
          amount: p.amount,
          status: 'PENDING',
          periodStart: p.periodStart,
          periodEnd: p.periodEnd,
          tenantId: r.tenantId,
          unitId: r.unitId,
        })),
      })
    }
  }

  console.log(
    `\n${rentals.length} mensalista(s) ativo(s); ${rentalsAffected} com cobranças faltando ` +
      `(${paymentsMissing} cobrança(s), ${brl(amountMissing)}).`,
  )
  console.log(apply ? 'Cobranças criadas.' : 'Nada foi gravado. Rode com --apply para criar as cobranças que faltam.')
}

main()
  .catch((err) => { console.error(err); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())
