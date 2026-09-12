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
  await prisma.landingPage.deleteMany({ where: { tenantId } }) // cascade -> assets
  await prisma.tournamentTeam.deleteMany({ where: { tenantId } })
  await prisma.tournament.deleteMany({ where: { tenantId } })
  await prisma.barOrderItem.deleteMany({ where: { tenantId } })
  await prisma.barTransaction.deleteMany({ where: { tenantId } })
  await prisma.barOrder.deleteMany({ where: { tenantId } })
  await prisma.barProduct.deleteMany({ where: { tenantId } })
  await prisma.barCategory.deleteMany({ where: { tenantId } })
  await prisma.rentalPayment.deleteMany({ where: { tenantId } })
  await prisma.rental.deleteMany({ where: { tenantId } })
  await prisma.payment.deleteMany({ where: { tenantId } })
  await prisma.booking.deleteMany({ where: { tenantId } })
  await prisma.courtSlotPrice.deleteMany({ where: { tenantId } })
  await prisma.courtPhoto.deleteMany({ where: { tenantId } })
  await prisma.timePeriod.deleteMany({ where: { tenantId } })
  await prisma.schedule.deleteMany({ where: { tenantId } })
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

  // ── Agendamentos: últimos 30 dias + hoje + próximos 14 ───────────────
  const HOUR_POOL: Record<'MANHA' | 'TARDE' | 'NOITE', number[]> = {
    MANHA: [6, 7, 8, 9, 10, 11],
    TARDE: [12, 13, 14, 15, 16, 17],
    NOITE: [18, 19, 20, 21, 22],
  }
  const PAYMENT_METHODS: [string, number][] = [['PIX', 55], ['CREDIT_CARD', 25], ['CASH', 12], ['DEBIT_CARD', 8]]

  let bookingCount = 0
  let paidTotal = 0
  for (let offset = -30; offset <= 14; offset++) {
    const dateStr = addDaysStr(todayStr, offset)
    const isWeekend = weekdayOf(dateStr) === 0 || weekdayOf(dateStr) === 6
    const isPast = offset < 0
    const isToday = offset === 0

    let count = randInt(6, 10)
    if (isWeekend) count = Math.min(10, count + randInt(1, 2))
    if (isToday) count = Math.max(count, 7)

    const usedSlots = new Set<string>() // `${courtId}_${startHour}` — evita 2 reservas no mesmo horário/quadra
    for (let i = 0; i < count; i++) {
      const shiftKey = weightedChoice<'MANHA' | 'TARDE' | 'NOITE'>([
        ['NOITE', isWeekend ? 55 : 45],
        ['TARDE', 30],
        ['MANHA', isWeekend ? 15 : 25],
      ])
      const court = randChoice(courts)
      let hour = randChoice(HOUR_POOL[shiftKey])
      let key = `${court.id}_${hour}`
      let attempts = 0
      while (usedSlots.has(key) && attempts < 8) {
        hour = randChoice(HOUR_POOL[shiftKey])
        key = `${court.id}_${hour}`
        attempts++
      }
      if (usedSlots.has(key)) continue
      usedSlots.add(key)

      const startTime = `${String(hour).padStart(2, '0')}:00`
      const endTime = `${String(hour + 1).padStart(2, '0')}:00`
      const client = randChoice(clients)
      const price = Number(court.pricePerSlot)

      // Status: passado -> maioria Concluído; futuro -> só Confirmado/Cancelado
      let status: string
      if (isPast) status = weightedChoice([['COMPLETED', 70], ['CONFIRMED', 20], ['CANCELLED', 10]])
      else status = weightedChoice([['CONFIRMED', 85], ['CANCELLED', 15]])

      const source = weightedChoice<'MANUAL' | 'PUBLIC'>([['MANUAL', 55], ['PUBLIC', 45]])

      // Reservas feitas nos últimos dias antes de agora (enviesado pra
      // recente), independente da data do jogo em si — é assim que fica
      // coerente no gráfico de receita, que agrupa por paidAt, não pela
      // data do agendamento.
      const createdAt = dateAtBR(addDaysStr(todayStr, -recentDaysAgo(45)))

      const booking = await prisma.booking.create({
        data: {
          tenantId, courtId: court.id, clientId: client.id,
          customerName: `${client.firstName} ${client.lastName}`, customerPhone: client.phone,
          date: dateAtBR(dateStr), startTime, endTime,
          totalPrice: price, status, source, createdAt,
        },
      })
      bookingCount++

      if (status !== 'CANCELLED') {
        const isPaid = rng() < 0.78 // "maioria paga"
        await prisma.payment.create({
          data: {
            tenantId, bookingId: booking.id, amount: price,
            method: weightedChoice(PAYMENT_METHODS),
            status: isPaid ? 'PAID' : 'PENDING',
            paidAt: isPaid ? createdAt : null,
            createdAt,
          },
        })
        if (isPaid) paidTotal += price
      }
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
  for (let offset = -30; offset <= 0; offset++) {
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
