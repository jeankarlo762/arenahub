// Seed de divulgação: popula o tenant "Arena Demonstração" (slug "demo") com
// dados fictícios densos, só para o painel ficar cheio e convincente em
// prints/vídeos de marketing. NÃO usar em produção — é destrutivo por
// desenho: apaga e recria do zero todos os dados de negócio deste tenant
// específico (Users e o próprio Tenant são preservados/upsertados, nunca
// apagados, pra manter o login estável entre execuções).
//
// Roda isolado do seed.ts principal (que cria o Super Admin + baseline) —
// pode rodar depois dele ou sozinho, é auto-suficiente.
import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

// PRNG determinístico (mulberry32) — mesma seed sempre gera a mesma
// distribuição de dados, pra prints consistentes entre execuções.
function mulberry32(seed: number) {
  let a = seed
  return function () {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rng = mulberry32(20260912)
const randInt = (min: number, max: number) => Math.floor(rng() * (max - min + 1)) + min
// Enviesado pra dias recentes (hoje é o mais provável) — usado no paidAt/
// createdAt dos pagamentos, pra "hoje" e os últimos dias sempre terem receita
// no gráfico em vez de ficar em zero por causa da distribuição uniforme.
const recentDaysAgo = (maxDays: number) => Math.floor(rng() * rng() * (maxDays + 1))
function randChoice<T>(arr: T[]): T {
  return arr[randInt(0, arr.length - 1)]
}
function weightedChoice<T>(options: [T, number][]): T {
  const total = options.reduce((s, [, w]) => s + w, 0)
  let roll = rng() * total
  for (const [value, weight] of options) {
    if (roll < weight) return value
    roll -= weight
  }
  return options[options.length - 1][0]
}
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(0, i)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// ── Datas ────────────────────────────────────────────────────────────────
// financial.service.ts (buildDateFilter) trabalha com o fuso de negócio fixo
// em -03:00 (Brasil), não com o fuso do processo. Se este script usasse
// `new Date()` + `setHours(0,0,0,0)` direto, a máquina que roda o seed
// poderia ter outro fuso e desalinhar "hoje" em UTC — os pagamentos de hoje
// cairiam no bucket de ontem no gráfico de receita. Por isso toda data aqui
// nasce como string 'YYYY-MM-DD' calculada no fuso de negócio, e só vira
// `Date` (sempre com o sufixo -03:00 explícito) na hora de gravar no banco.
const BR_TZ = 'America/Sao_Paulo'
const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: BR_TZ }).format(new Date())

function addDaysStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  dt.setUTCDate(dt.getUTCDate() + days)
  return dt.toISOString().slice(0, 10)
}
function weekdayOf(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}
function endOfMonthStr(monthStartStr: string): string {
  const nextMonth1st = addDaysStr(monthStartStr, 32).slice(0, 8) + '01'
  return addDaysStr(nextMonth1st, -1)
}
function dateAtBR(dateStr: string, time = '00:00:00'): Date {
  return new Date(`${dateStr}T${time}-03:00`)
}

const monthStartStr = `${todayStr.slice(0, 7)}-01`

const FIRST_NAMES = [
  'Lucas', 'Mariana', 'Gabriel', 'Beatriz', 'Rafael', 'Camila', 'Thiago', 'Larissa',
  'Bruno', 'Juliana', 'Felipe', 'Fernanda', 'Diego', 'Amanda', 'Matheus', 'Patrícia',
  'Rodrigo', 'Vanessa',
]
const LAST_NAMES = [
  'Almeida', 'Ferreira', 'Souza', 'Lima', 'Oliveira', 'Rocha', 'Martins', 'Costa',
  'Carvalho', 'Ribeiro', 'Barbosa', 'Nascimento', 'Pereira', 'Cardoso', 'Gomes',
  'Araújo', 'Teixeira', 'Correia',
]

async function main() {
  console.log('🌱 Seed de divulgação (Arena Demonstração)...\n')

  // ── Tenant + Users ──────────────────────────────────────────────────────
  const tenant = await prisma.tenant.upsert({
    where: { email: 'demo@arenahub.com' },
    update: { name: 'Arena Demonstração', bookingSlug: 'demo', landingSlug: 'demo', active: true },
    create: {
      name: 'Arena Demonstração',
      email: 'demo@arenahub.com',
      bookingSlug: 'demo',
      landingSlug: 'demo',
      mrrValue: 199,
      setupFee: 500,
    },
  })
  const tenantId = tenant.id

  await prisma.user.upsert({
    where: { email: 'admin@quadras.com' },
    update: { tenantId, active: true },
    create: {
      name: 'Administrador', email: 'admin@quadras.com',
      passwordHash: await bcrypt.hash('admin123', 10), role: 'ADMIN', tenantId,
    },
  })
  await prisma.user.upsert({
    where: { email: 'operador@quadras.com' },
    update: { tenantId, active: true },
    create: {
      name: 'Operador Padrão', email: 'operador@quadras.com',
      passwordHash: await bcrypt.hash('op123456', 10), role: 'OPERATOR', tenantId,
    },
  })

  // ── Limpa dados de negócio deste tenant (ordem respeita FKs sem cascade) ──
  console.log('🧹 Limpando dados anteriores...')
  // Registros antigos podem ter ficado sem tenantId: apaga também pelo pai (quadra, comanda, torneio...).
  const byCourt = { OR: [{ tenantId }, { court: { tenantId } }] }
  const byOrder = { OR: [{ tenantId }, { order: { tenantId } }] }
  await prisma.landingPage.deleteMany({ where: { tenantId } }) // cascade -> assets
  await prisma.couponRedemption.deleteMany({ where: { coupon: { tenantId } } })
  await prisma.coupon.deleteMany({ where: { tenantId } })
  await prisma.promotion.deleteMany({ where: { tenantId } }) // cascade -> itens
  await prisma.manualEntry.deleteMany({ where: { tenantId } })
  await prisma.fixedExpense.deleteMany({ where: { tenantId } })
  await prisma.tournamentTeam.deleteMany({ where: { OR: [{ tenantId }, { tournament: byCourt }] } })
  await prisma.tournament.deleteMany({ where: byCourt })
  await prisma.barOrderItem.deleteMany({ where: { OR: [...byOrder.OR, { product: { tenantId } }] } })
  await prisma.barTransaction.deleteMany({ where: byOrder })
  await prisma.barOrder.deleteMany({ where: { tenantId } })
  await prisma.barProduct.deleteMany({ where: { tenantId } })
  await prisma.barCategory.deleteMany({ where: { tenantId } })
  await prisma.rentalPayment.deleteMany({ where: { OR: [{ tenantId }, { rental: byCourt }] } })
  await prisma.payment.deleteMany({ where: { OR: [{ tenantId }, { booking: byCourt }] } })
  await prisma.booking.deleteMany({ where: byCourt })
  await prisma.rental.deleteMany({ where: { OR: [...byCourt.OR, { client: { tenantId } }] } })
  await prisma.courtSlotPrice.deleteMany({ where: { tenantId } })
  await prisma.courtPhoto.deleteMany({ where: { tenantId } })
  await prisma.timePeriod.deleteMany({ where: byCourt })
  await prisma.schedule.deleteMany({ where: byCourt })
  await prisma.court.deleteMany({ where: { tenantId } })
  await prisma.shift.deleteMany({ where: { tenantId } })
  await prisma.client.deleteMany({ where: { tenantId } })

  // ── Quadras ───────────────────────────────────────────────────────────
  const courtDefs = [
    { name: 'Beach Tennis 1', type: 'Beach Tennis', price: 90, capacity: 4 },
    { name: 'Beach Tennis 2', type: 'Beach Tennis', price: 90, capacity: 4 },
    { name: 'Society A', type: 'Futebol Society', price: 130, capacity: 14 },
    { name: 'Vôlei de Praia 1', type: 'Vôlei de Praia', price: 100, capacity: 4 },
  ]
  const courts = []
  for (const c of courtDefs) {
    courts.push(await prisma.court.create({
      data: {
        tenantId, name: c.name, type: c.type, pricePerSlot: c.price, capacity: c.capacity,
        slotMinutes: 60, active: true,
        description: `Quadra de ${c.type.toLowerCase()} com estrutura completa.`,
      },
    }))
  }
  console.log(`✅ ${courts.length} quadras`)

  // Turnos ativos — sem isso a arena aparece "sempre fechada" no painel/site.
  const shifts = [
    { key: 'MANHA', startTime: '06:00', endTime: '12:00' },
    { key: 'TARDE', startTime: '12:00', endTime: '18:00' },
    { key: 'NOITE', startTime: '18:00', endTime: '23:00' },
  ]
  for (const s of shifts) {
    await prisma.shift.create({ data: { tenantId, key: s.key, startTime: s.startTime, endTime: s.endTime, active: true } })
  }
  console.log(`✅ ${shifts.length} turnos`)

  // ── Clientes ──────────────────────────────────────────────────────────
  const clientNames = shuffle(FIRST_NAMES.map((f, i) => `${f} ${LAST_NAMES[i]}`))
  const clients = []
  for (let i = 0; i < clientNames.length; i++) {
    const [firstName, ...rest] = clientNames[i].split(' ')
    clients.push(await prisma.client.create({
      data: {
        tenantId, firstName, lastName: rest.join(' '),
        phone: `(48) 9${String(9800 + i).padStart(4, '0')}-${String(1000 + i * 7).padStart(4, '0')}`,
      },
    }))
  }
  console.log(`✅ ${clients.length} clientes`)

  // ── Mensalistas (5 ativos, horário fixo semanal) ─────────────────────
  const rentalPicks = clients.slice(0, 5)
  const rentalSlots = [
    { weekday: 1, startTime: '19:00', endTime: '20:00', court: courts[2] }, // seg, Society A
    { weekday: 2, startTime: '07:00', endTime: '08:00', court: courts[0] }, // ter, Beach Tennis 1
    { weekday: 3, startTime: '20:00', endTime: '21:00', court: courts[3] }, // qua, Vôlei de Praia
    { weekday: 4, startTime: '18:00', endTime: '19:00', court: courts[1] }, // qui, Beach Tennis 2
    { weekday: 5, startTime: '19:00', endTime: '20:00', court: courts[2] }, // sex, Society A
  ]
  const paymentDays = [5, 10, 15, 20, 25]

  for (let i = 0; i < rentalPicks.length; i++) {
    const client = rentalPicks[i]
    const slot = rentalSlots[i]
    const price = Number(slot.court.pricePerSlot)
    const rental = await prisma.rental.create({
      data: {
        tenantId, courtId: slot.court.id, clientId: client.id,
        clientName: `${client.firstName} ${client.lastName}`, clientPhone: client.phone,
        weekdays: JSON.stringify([slot.weekday]),
        slots: JSON.stringify([{ startTime: slot.startTime, endTime: slot.endTime, price }]),
        startDate: dateAtBR(addDaysStr(todayStr, -randInt(90, 180))),
        plan: 'CUSTOM', paymentMethod: 'PIX', paymentDay: paymentDays[i],
        paymentFrequency: 'MONTHLY', active: true,
      },
    })
    // Mês atual: 4 de 5 já pagaram, 1 fica em atraso (dispara o alerta do Dashboard)
    const overdue = i === 4
    // A "em atraso" precisa de dueDate < hoje, independente de qual dia do
    // mês caímos ao rodar o seed — por isso não usa o dia fixo de cobrança
    // (paymentDay) pra essa, só pras 4 pagas em dia.
    const dueDateStr = overdue
      ? addDaysStr(todayStr, -randInt(2, 6))
      : `${monthStartStr.slice(0, 8)}${String(paymentDays[i]).padStart(2, '0')}`
    await prisma.rentalPayment.create({
      data: {
        tenantId, rentalId: rental.id,
        dueDate: dateAtBR(dueDateStr),
        amount: price * 4, // ~4 semanas no mês
        status: overdue ? 'PENDING' : 'PAID',
        paidAt: overdue ? null : dateAtBR(addDaysStr(todayStr, -randInt(1, 8))),
        periodStart: dateAtBR(monthStartStr),
        periodEnd: dateAtBR(endOfMonthStr(monthStartStr)),
      },
    })
  }
  console.log(`✅ ${rentalPicks.length} mensalistas (1 em atraso, de propósito)`)

  // ── Agendamentos: 90 dias pra trás + hoje + próximos 14 ──────────────
  const HOUR_POOL: Record<'MANHA' | 'TARDE' | 'NOITE', number[]> = {
    MANHA: [6, 7, 8, 9, 10, 11],
    TARDE: [12, 13, 14, 15, 16, 17],
    NOITE: [18, 19, 20, 21, 22],
  }
  const PAYMENT_METHODS: [string, number][] = [['PIX', 55], ['CREDIT_CARD', 25], ['CASH', 12], ['DEBIT_CARD', 8]]

  // O card "vs. período anterior" do Financeiro (Financial/index.tsx,
  // getPrevPeriod) NÃO compara com o mês civil anterior — compara com uma
  // janela retroativa do MESMO TAMANHO, colada imediatamente antes do
  // período filtrado. As eras abaixo existem pra dar a essas duas janelas
  // específicas volume e taxa de pagamento DIFERENTES entre si (mais
  // reservas e mais pago agora, pendência caindo) — sem isso, os 4 cards
  // (Total/Recebido/Pendente/Transações) crescem todos na mesma proporção,
  // porque vêm da mesma distribuição de volume ao longo do tempo.
  //
  // getPrevPeriod usa `new Date(str+'T00:00:00').toISOString()` — isso
  // arredonda pro fuso LOCAL da máquina e depois converte pra UTC, o que
  // desloca a janela em 1 dia sempre que o fuso local está à frente de UTC
  // (ex.: Europa). Replicamos a MESMA conta aqui (em vez de recalcular a
  // janela "certa" à mão) pra cravar o total exatamente na janela que o
  // navegador desta máquina realmente vai pedir — senão sobra 1 dia da
  // alocação exata fora da janela e entra 1 dia aleatório de outra era no
  // lugar, e as porcentagens saem diferentes do que foi calibrado.
  function getPrevPeriodLikeFrontend(startStr: string, endStr: string) {
    const s = new Date(`${startStr}T00:00:00`)
    const e = new Date(`${endStr}T00:00:00`)
    const days = Math.round((e.getTime() - s.getTime()) / 86400000) + 1
    const prevEnd = new Date(s.getTime() - 86400000)
    const prevStart = new Date(prevEnd.getTime() - (days - 1) * 86400000)
    return { prevStart: prevStart.toISOString().slice(0, 10), prevEnd: prevEnd.toISOString().slice(0, 10) }
  }
  function offsetOf(dateStr: string): number {
    return Math.round((dateAtBR(dateStr).getTime() - dateAtBR(todayStr).getTime()) / 86400000)
  }
  const currWindowStart = offsetOf(monthStartStr)
  const currWindowEnd = 0
  const { prevStart: prevStartStr, prevEnd: prevEndStr } = getPrevPeriodLikeFrontend(monthStartStr, todayStr)
  const prevWindowStart = offsetOf(prevStartStr)
  const prevWindowEnd = offsetOf(prevEndStr)

  type Era = 'OLD' | 'MID' | 'FUTURE'
  function eraOf(offset: number): Era {
    if (offset > 0) return 'FUTURE'
    if (offset >= -60) return 'MID'
    return 'OLD'
  }
  const ERA_PARAMS: Record<Era, { countRange: [number, number]; paidProb: number }> = {
    OLD:    { countRange: [4, 7],  paidProb: 0.68 },
    MID:    { countRange: [5, 9],  paidProb: 0.72 },
    FUTURE: { countRange: [6, 10], paidProb: 0.80 },
  }

  // Espalha `total` de forma IRREGULAR (nunca uniforme) pelos `days` dias,
  // com leve reforço nos fins de semana — usado pra cravar exatamente os
  // totais pagos/pendentes de cada janela do card "vs. período anterior"
  // (ver explicação abaixo) sem depender de sorteio convergir sozinho numa
  // amostra de só 12 dias, que na prática oscilava demais entre execuções.
  function allocateIrregular(total: number, dateStrs: string[]): number[] {
    const weights = dateStrs.map((d) => {
      const isWeekend = weekdayOf(d) === 0 || weekdayOf(d) === 6
      return (0.55 + rng()) * (isWeekend ? 1.35 : 1)
    })
    const weightSum = weights.reduce((a, b) => a + b, 0)
    const raw = weights.map((w) => (w / weightSum) * total)
    const floors = raw.map(Math.floor)
    let remainder = total - floors.reduce((a, b) => a + b, 0)
    const order = raw
      .map((v, i) => ({ i, frac: v - Math.floor(v) }))
      .sort((a, b) => b.frac - a.frac)
    const result = [...floors]
    for (let k = 0; k < remainder; k++) result[order[k % order.length].i]++
    return result
  }

  let bookingCount = 0
  let paidTotal = 0

  // Uma reserva completa: quadra/horário/cliente aleatórios, com o viés de
  // turno noite/fim-de-semana de sempre. `payment` null = cancelada (sem
  // Payment, não entra em nenhuma métrica financeira).
  async function createBooking(dateStr: string, createdAt: Date, payment: 'PAID' | 'PENDING' | null, courtOverride?: typeof courts[number]) {
    const isWeekend = weekdayOf(dateStr) === 0 || weekdayOf(dateStr) === 6
    const shiftKey = weightedChoice<'MANHA' | 'TARDE' | 'NOITE'>([
      ['NOITE', isWeekend ? 55 : 45],
      ['TARDE', 30],
      ['MANHA', isWeekend ? 15 : 25],
    ])
    const court = courtOverride ?? randChoice(courts)
    const hour = randChoice(HOUR_POOL[shiftKey])
    const startTime = `${String(hour).padStart(2, '0')}:00`
    const endTime = `${String(hour + 1).padStart(2, '0')}:00`
    const client = randChoice(clients)
    const price = Number(court.pricePerSlot)
    const isPastPlay = dateStr < todayStr
    const status = payment === null
      ? 'CANCELLED'
      : isPastPlay
        ? randChoice(['COMPLETED', 'COMPLETED', 'COMPLETED', 'CONFIRMED'])
        : 'CONFIRMED'
    const source = weightedChoice<'MANUAL' | 'PUBLIC'>([['MANUAL', 55], ['PUBLIC', 45]])

    const booking = await prisma.booking.create({
      data: {
        tenantId, courtId: court.id, clientId: client.id,
        customerName: `${client.firstName} ${client.lastName}`, customerPhone: client.phone,
        date: dateAtBR(dateStr), startTime, endTime,
        totalPrice: price, status, source, createdAt,
      },
    })
    bookingCount++
    if (payment) {
      await prisma.payment.create({
        data: {
          tenantId, bookingId: booking.id, amount: price,
          method: weightedChoice(PAYMENT_METHODS),
          status: payment,
          paidAt: payment === 'PAID' ? createdAt : null,
          createdAt,
        },
      })
      if (payment === 'PAID') paidTotal += price
    }
  }

  // ── OLD/MID/FUTURE: geração probabilística de sempre (não afeta o card) ──
  for (let offset = -90; offset <= 14; offset++) {
    if (offset >= prevWindowStart && offset <= currWindowEnd) continue // tratado abaixo, à parte
    const dateStr = addDaysStr(todayStr, offset)
    const isWeekend = weekdayOf(dateStr) === 0 || weekdayOf(dateStr) === 6
    const era = eraOf(offset)
    const { countRange, paidProb } = ERA_PARAMS[era]

    let count = randInt(countRange[0], countRange[1])
    if (isWeekend) count += randInt(1, 2)

    const usedSlots = new Set<string>()
    for (let i = 0; i < count; i++) {
      // Evita 2 reservas na mesma quadra/horário no dia — tentativa simples,
      // pula a reserva se não achar horário livre em poucas tentativas.
      let attempts = 0
      let slotKey = ''
      do {
        slotKey = `${randChoice(courts).id}_${randInt(6, 22)}`
        attempts++
      } while (usedSlots.has(slotKey) && attempts < 8)
      if (usedSlots.has(slotKey)) continue
      usedSlots.add(slotKey)

      const cancelled = rng() < (offset < 0 ? 0.1 : 0.15)
      // FUTURE sorteia 24-75 dias atrás (nunca 0-23) — de propósito NUNCA cai
      // dentro de [prevWindowStart, currWindowEnd]: essas duas janelas têm
      // totais exatos calculados abaixo (fillWindow), e reserva futura
      // vazando ali por sorteio inflava os totais de forma imprevisível.
      const createdAtOffset = era === 'FUTURE' ? -randInt(-prevWindowStart + 1, 75) : offset - randInt(0, 4)
      const createdAt = dateAtBR(addDaysStr(todayStr, createdAtOffset))
      const payment = cancelled ? null : rng() < paidProb ? 'PAID' : 'PENDING'
      await createBooking(dateStr, createdAt, payment)
    }
  }

  // ── PREV/CURR: totais exatos, pra calibrar o card "vs. período anterior" ──
  // curr = mês corrente até hoje (colado nos valores reais do filtro "Mês");
  // prev = calculado por getPrevPeriodLikeFrontend acima, byte a byte igual
  // ao que o navegador desta máquina pede. Os totais abaixo foram resolvidos
  // algebricamente (não é chute) pra essas
  // duas janelas específicas caírem nas faixas pedidas: Recebido +20%,
  // Pendente -12%, e o total de transações (+14,7%) dentro de Total[12,22]
  // e Transações[8,18] ao mesmo tempo — Total e Transações usam a MESMA
  // razão de contagem (ambos são função de paid+pending), então calibrar uma
  // calibra a outra; só Recebido/Pendente dependem da divisão paga/pendente.
  const PREV_TARGET = { paid: 125, pending: 25 } // 150 no total, 83,3% pago
  const CURR_TARGET = { paid: 150, pending: 24 } // 174 no total, 86,2% pago -> Recebido +20%, Pendente -4%, Total/Transações +16%

  async function fillWindow(startOffset: number, endOffset: number, target: { paid: number; pending: number }) {
    const dateStrs: string[] = []
    for (let o = startOffset; o <= endOffset; o++) dateStrs.push(addDaysStr(todayStr, o))

    const paidPerDay = allocateIrregular(target.paid, dateStrs)
    const pendingPerDay = allocateIrregular(target.pending, dateStrs)
    // Canceladas soltas por cima, só pra variedade de status — não entram em
    // Payment, então não mexem em nada do card financeiro.
    const cancelledPerDay = allocateIrregular(randInt(8, 14), dateStrs)

    // Rodízio de quadras (não sorteio) pro preço médio pago/pendente sair
    // igual nas duas janelas — com só ~25 itens por grupo, sorteio livre dava
    // uma diferença de preço médio aleatória grande o suficiente pra virar o
    // sinal do percentual de Pendente de uma execução pra outra.
    let paidCourtIdx = 0
    let pendingCourtIdx = 0
    for (let i = 0; i < dateStrs.length; i++) {
      const dateStr = dateStrs[i]
      // createdAt = a própria data do jogo (lag 0): janelas de só 12 dias não
      // toleram vazamento pra fora — um lag de "reservado alguns dias antes"
      // empurraria reservas do início da janela pra fora dela sem nada
      // compensando do lado de fora, o que sub-contava a janela na prática.
      const createdAt = dateAtBR(dateStr)
      for (let p = 0; p < paidPerDay[i]; p++) await createBooking(dateStr, createdAt, 'PAID', courts[paidCourtIdx++ % courts.length])
      for (let p = 0; p < pendingPerDay[i]; p++) await createBooking(dateStr, createdAt, 'PENDING', courts[pendingCourtIdx++ % courts.length])
      for (let p = 0; p < cancelledPerDay[i]; p++) await createBooking(dateStr, createdAt, null)
    }
  }
  await fillWindow(prevWindowStart, prevWindowEnd, PREV_TARGET)
  await fillWindow(currWindowStart, currWindowEnd, CURR_TARGET)
  // "hoje" (offset 0, dentro da janela atual) sempre com pelo menos 7 —
  // fillWindow já distribui volume irregular ali, isso só garante o piso.
  const todayCount = await prisma.booking.count({ where: { tenantId, date: dateAtBR(todayStr) } })
  if (todayCount < 7) {
    for (let i = todayCount; i < 7; i++) {
      await createBooking(todayStr, dateAtBR(todayStr), rng() < 0.8 ? 'PAID' : 'PENDING')
    }
  }

  console.log(`✅ ${bookingCount} agendamentos (receita paga aproximada no período: R$ ${paidTotal.toFixed(2)})`)

  // ── Torneios ──────────────────────────────────────────────────────────
  const teamNamePool = [
    'Areia Quente', 'Raquete Dourada', 'Smash Bros', 'Net Hunters', 'Fúria da Praia',
    'Bloco de Concreto', 'Time Relâmpago', 'Vibe Positiva',
  ]
  const playerPool = clientNames.map((n) => ({ name: n }))

  // 1) Encerrado, com resultado completo (8 times, chaveamento cheio)
  {
    const startDate = dateAtBR(addDaysStr(todayStr, -20))
    const endDate = dateAtBR(addDaysStr(todayStr, -18))
    const tournament = await prisma.tournament.create({
      data: {
        tenantId, name: 'Copa Verão Beach Tennis 2026', sport: 'Beach Tennis',
        description: 'Campeonato interno de beach tennis com premiação em dinheiro.',
        startDate, endDate, status: 'FINISHED', matchType: 'DOUBLES', maxTeams: 8,
        prizeInfo: '1º lugar: R$500 | 2º lugar: R$250 | 3º lugar: R$100',
        courtId: courts[0].id,
      },
    })
    const teams = []
    for (let i = 0; i < 8; i++) {
      teams.push(await prisma.tournamentTeam.create({
        data: {
          tenantId, tournamentId: tournament.id, name: teamNamePool[i],
          players: JSON.stringify([randChoice(playerPool), randChoice(playerPool)]),
          groupNumber: i,
        },
      }))
    }
    // round0: 4 partidas (quartas) — time de índice par avança
    const bracket: { round: number; matchIndex: number; winnerId: string | null }[] = []
    for (let m = 0; m < 4; m++) bracket.push({ round: 0, matchIndex: m, winnerId: teams[m * 2].id })
    // round1: 2 partidas (semifinal) — vencedores das quartas 0&1 -> semi 0; 2&3 -> semi 1
    bracket.push({ round: 1, matchIndex: 0, winnerId: teams[0].id })
    bracket.push({ round: 1, matchIndex: 1, winnerId: teams[4].id })
    // round2: final
    bracket.push({ round: 2, matchIndex: 0, winnerId: teams[0].id })
    await prisma.tournament.update({
      where: { id: tournament.id },
      data: { bracketData: JSON.stringify(bracket), champion: teams[0].name },
    })
    console.log('✅ Torneio 1/3: encerrado com resultado (campeão definido)')
  }

  // 2) Em andamento, chaveamento parcialmente preenchido (4 times, só 1ª fase decidida)
  {
    const startDate = dateAtBR(addDaysStr(todayStr, -3))
    const endDate = dateAtBR(addDaysStr(todayStr, 2))
    const tournament = await prisma.tournament.create({
      data: {
        tenantId, name: 'Torneio Relâmpago de Vôlei de Praia', sport: 'Vôlei de Praia',
        description: 'Torneio eliminatório de fim de semana.',
        startDate, endDate, status: 'IN_PROGRESS', matchType: 'DOUBLES', maxTeams: 4,
        prizeInfo: '1º lugar: troféu + kit esportivo', courtId: courts[3].id,
      },
    })
    const teams = []
    for (let i = 0; i < 4; i++) {
      teams.push(await prisma.tournamentTeam.create({
        data: {
          tenantId, tournamentId: tournament.id, name: teamNamePool[i],
          players: JSON.stringify([randChoice(playerPool), randChoice(playerPool)]),
          groupNumber: i,
        },
      }))
    }
    const bracket = [
      { round: 0, matchIndex: 0, winnerId: teams[0].id },
      { round: 0, matchIndex: 1, winnerId: teams[2].id },
      // final (round 1) ainda não decidida
    ]
    await prisma.tournament.update({ where: { id: tournament.id }, data: { bracketData: JSON.stringify(bracket) } })
    console.log('✅ Torneio 2/3: em andamento com chaveamento parcial')
  }

  // 3) Aberto, inscrições parciais (vagas pra 8, só 3 times inscritos)
  {
    const startDate = dateAtBR(addDaysStr(todayStr, 20))
    const endDate = dateAtBR(addDaysStr(todayStr, 22))
    const tournament = await prisma.tournament.create({
      data: {
        tenantId, name: 'Copa Society de Primavera', sport: 'Futebol Society',
        description: 'Inscrições abertas — vagas limitadas.',
        startDate, endDate, status: 'OPEN', matchType: 'TEAM', maxTeams: 8,
        prizeInfo: '1º lugar: R$800 | 2º lugar: R$400', courtId: courts[2].id,
      },
    })
    for (let i = 0; i < 3; i++) {
      await prisma.tournamentTeam.create({
        data: {
          tenantId, tournamentId: tournament.id, name: teamNamePool[5 + i],
          players: JSON.stringify(Array.from({ length: 5 }, () => randChoice(playerPool))),
          groupNumber: i,
        },
      })
    }
    console.log('✅ Torneio 3/3: aberto com inscrições parciais (3/8 times)')
  }

  // ── Bar/Comandas ──────────────────────────────────────────────────────
  const categoriesDefs = [
    { name: 'Bebidas', products: [
      { name: 'Água Mineral', price: 5 }, { name: 'Refrigerante Lata', price: 7 },
      { name: 'Cerveja Long Neck', price: 10 }, { name: 'Isotônico', price: 8 },
    ]},
    { name: 'Lanches', products: [
      { name: 'Açaí na Tigela', price: 18 }, { name: 'Sanduíche Natural', price: 15 },
      { name: 'Batata Frita', price: 20 }, { name: 'Barra de Cereal', price: 6 },
    ]},
  ]
  const products = []
  for (const cat of categoriesDefs) {
    const category = await prisma.barCategory.create({ data: { tenantId, name: cat.name } })
    for (const p of cat.products) {
      products.push(await prisma.barProduct.create({
        data: { tenantId, categoryId: category.id, name: p.name, price: p.price, costPrice: p.price * 0.45 },
      }))
    }
  }
  console.log(`✅ ${products.length} produtos de bar em ${categoriesDefs.length} categorias`)

  let orderNumber = 1
  let barOrdersCount = 0
  for (let offset = -90; offset <= 0; offset++) {
    // Hoje e ontem sempre têm comanda — é onde forçamos as 2 abertas de
    // propósito logo abaixo; nos demais dias, movimento é só probabilístico.
    if (offset !== 0 && offset !== -1 && rng() > 0.55) continue
    const dateStr = addDaysStr(todayStr, offset)
    const ordersToday = randInt(1, 4)
    for (let i = 0; i < ordersToday; i++) {
      const isLastOrderToday = offset === 0 && i === ordersToday - 1
      const isOpen = isLastOrderToday || (offset === -1 && i === 0) // deixa 2 comandas abertas de propósito
      const client = randChoice(clients)
      const items = shuffle(products).slice(0, randInt(2, 4))
      let total = 0
      const orderItemsData = items.map((p) => {
        const quantity = randInt(1, 3)
        const subtotal = Number(p.price) * quantity
        total += subtotal
        return { productId: p.id, quantity, unitPrice: p.price, subtotal }
      })
      const order = await prisma.barOrder.create({
        data: {
          tenantId, number: ((orderNumber++ - 1) % 30) + 1,
          customerName: `${client.firstName} ${client.lastName}`, clientId: client.id,
          status: isOpen ? 'OPEN' : 'CLOSED',
          total, paidAmount: isOpen ? 0 : total,
          paymentMethod: isOpen ? null : weightedChoice(PAYMENT_METHODS),
          createdAt: dateAtBR(dateStr, `${String(randInt(11, 22)).padStart(2, '0')}:00:00`),
        },
      })
      for (const item of orderItemsData) {
        await prisma.barOrderItem.create({ data: { tenantId, orderId: order.id, ...item } })
      }
      if (!isOpen) {
        await prisma.barTransaction.create({
          data: { tenantId, orderId: order.id, amount: total, paymentMethod: order.paymentMethod! },
        })
      }
      barOrdersCount++
    }
  }
  console.log(`✅ ${barOrdersCount} comandas (2 abertas de propósito, pro alerta do Dashboard)`)

  // ── Financeiro: despesas fixas e lançamentos manuais ────────────────
  // Sem isso as telas de Financeiro/Fluxo de caixa ficam só com receita de reservas.
  const fixedExpenses = [
    { name: 'Aluguel do espaço', category: 'RENT', amount: 6500, dueDay: 5 },
    { name: 'Energia elétrica', category: 'UTILITIES', amount: 1850, dueDay: 10 },
    { name: 'Água', category: 'UTILITIES', amount: 420, dueDay: 12 },
    { name: 'Internet e telefonia', category: 'UTILITIES', amount: 290, dueDay: 15 },
    { name: 'Folha — recepção e limpeza', category: 'PAYROLL', amount: 4200, dueDay: 5 },
    { name: 'Manutenção das quadras (areia/rede)', category: 'MAINTENANCE', amount: 780, dueDay: 20 },
    { name: 'Marketing e anúncios', category: 'MARKETING', amount: 600, dueDay: 25 },
  ]
  for (const e of fixedExpenses) {
    await prisma.fixedExpense.create({ data: { tenantId, ...e } })
  }
  const manualEntries = [
    { type: 'INCOME', description: 'Patrocínio — loja de materiais esportivos', amount: 1500, daysAgo: 3, method: 'PIX' },
    { type: 'INCOME', description: 'Aluguel do salão para evento corporativo', amount: 2200, daysAgo: 9, method: 'TRANSFER' },
    { type: 'INCOME', description: 'Venda de camisetas da arena', amount: 640, daysAgo: 6, method: 'CARD' },
    { type: 'EXPENSE', description: 'Reposição de bolas e raquetes de aluguel', amount: 890, daysAgo: 4, method: 'CARD' },
    { type: 'EXPENSE', description: 'Compra de areia para a quadra 2', amount: 1350, daysAgo: 11, method: 'PIX' },
    { type: 'EXPENSE', description: 'Troca de refletores', amount: 970, daysAgo: 15, method: 'CASH' },
    { type: 'EXPENSE', description: 'Material de limpeza', amount: 210, daysAgo: 1, method: 'CASH' },
  ]
  for (const m of manualEntries) {
    await prisma.manualEntry.create({
      data: { tenantId, type: m.type, description: m.description, amount: m.amount, method: m.method, date: dateAtBR(addDaysStr(todayStr, -m.daysAgo)) },
    })
  }
  console.log(`✅ ${fixedExpenses.length} despesas fixas e ${manualEntries.length} lançamentos manuais`)

  // ── Marketing: cupons e promoções (ativa, recorrente, esgotado, expirado) ──
  const coupons = [
    { code: 'BEMVINDO10', description: 'Primeira reserva', discountPercent: 10, maxUses: 100, usedCount: 23 },
    { code: 'NATAL20', description: 'Campanha de fim de ano', discountPercent: 20, maxDiscount: 40, expiresAt: dateAtBR(addDaysStr(todayStr, 20), '23:59:59'), usedCount: 8 },
    { code: 'AMIGOS15', description: 'Grupo de 4 ou mais', discountPercent: 15, minAmount: 120, maxUses: 30, usedCount: 30 },
    { code: 'VERAO5', description: 'Campanha encerrada', discountPercent: 5, expiresAt: dateAtBR(addDaysStr(todayStr, -15), '23:59:59'), usedCount: 41, active: false },
  ]
  for (const c of coupons) await prisma.coupon.create({ data: { tenantId, ...c } })

  const productByName = (name: string) => products.find((p) => p.name === name)
  const promoOf = async (data: Parameters<typeof prisma.promotion.create>[0]['data'], items: { barProductId?: string; courtId?: string; role?: string; quantity?: number }[]) => {
    const promo = await prisma.promotion.create({ data })
    for (const it of items) await prisma.promotionItem.create({ data: { tenantId, promotionId: promo.id, ...it } })
  }
  await promoOf(
    { tenantId, name: 'Cerveja em dobro', type: 'BUY_X_GET_Y', scope: 'BAR_PRODUCTS', description: 'Compre 1 e leve 2', buyQuantity: 1, getQuantity: 2, recurring: true, weekdays: JSON.stringify([5]) },
    [{ barProductId: productByName('Cerveja Long Neck')?.id, role: 'BUY' }].filter((i) => i.barProductId) as { barProductId: string; role: string }[],
  )
  await promoOf(
    { tenantId, name: 'Combo pós-jogo', type: 'BUNDLE', scope: 'BAR_PRODUCTS', description: 'Açaí + isotônico', bundlePrice: 22, startDate: dateAtBR(addDaysStr(todayStr, -5)), endDate: dateAtBR(addDaysStr(todayStr, 25)) },
    [productByName('Açaí na Tigela'), productByName('Isotônico')].flatMap((p) => (p ? [{ barProductId: p.id, role: 'BUY', quantity: 1 }] : [])),
  )
  await promoOf(
    { tenantId, name: 'Happy hour das quadras', type: 'DISCOUNT', scope: 'COURTS', description: '20% de desconto de segunda a quinta, 14h às 17h', discountPercent: 20, recurring: true, weekdays: JSON.stringify([1, 2, 3, 4]), startTime: '14:00', endTime: '17:00' },
    courts.slice(0, 2).map((c) => ({ courtId: c.id })),
  )
  console.log(`✅ ${coupons.length} cupons e 3 promoções`)

  // ── Landing Page (completa e publicada) ─────────────────────────────
  await prisma.landingPage.create({
    data: {
      tenantId, published: true,
      heroTitle: 'Sua quadra, sempre pronta pro jogo',
      heroSubtitle: 'Beach Tennis, Vôlei de Praia e Futebol Society em quadras de primeira, com reserva rápida pelo WhatsApp.',
      aboutText: 'A Arena Demonstração reúne 4 quadras profissionais num só endereço, pensadas pra quem leva o esporte a sério — e também pra quem só quer jogar com os amigos no fim de semana. Estrutura completa, bar no local e horários flexíveis todos os dias.',
      themeColor: '#0F766E',
      ctaLabel: 'Reservar horário',
      contactPhone: '(48) 99800-0001',
      contactEmail: 'contato@arenademonstracao.com.br',
      instagram: '@arenademonstracao',
      whatsapp: '(48) 99800-0001',
      address: 'Av. Exemplo, 1000 - Centro, Tubarão - SC, 88700-000',
      showCourtsHighlight: true,
      differentialsJson: JSON.stringify([
        { title: '4 quadras profissionais', description: 'Beach Tennis, Vôlei de Praia e Futebol Society num só lugar.' },
        { title: 'Reserva pelo WhatsApp', description: 'Confirma seu horário em minutos, sem complicação.' },
        { title: 'Bar completo no local', description: 'Bebidas e lanches pra depois do jogo.' },
        { title: 'Torneios frequentes', description: 'Campeonatos internos com premiação todo mês.' },
      ]),
      testimonialsJson: JSON.stringify([
        { text: 'Estrutura excelente e reserva super prática pelo WhatsApp.', author: 'Cliente Arena Demonstração' },
        { text: 'Jogo toda semana com meu grupo, nunca tivemos problema de horário.', author: 'Cliente Arena Demonstração' },
        { text: 'O bar depois do jogo é o toque final. Recomendo demais.', author: 'Cliente Arena Demonstração' },
      ]),
    },
  })
  console.log('✅ Landing page publicada em /site/demo')

  console.log('\n🎉 Seed de divulgação concluído!\n')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
