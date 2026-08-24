import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { prisma } from '../config/database'
import * as courtsApi from '../services/court.service'
import { timesOverlap } from '../utils/date'
import { sendMessage as sendWhatsApp } from '../services/baileys.service'
import { notifyNewBookingEmail } from '../services/email.service'
import { getDayHours } from '../services/business-hours.service'
import { getActivePeriods, resolveBookingPricing } from '../services/time-period.service'
import { VALID_STATUS_TRANSITIONS } from '../services/booking.service'
import * as briefingService from '../services/briefing.service'
import { submitBriefingSchema, briefingTypeParamSchema } from '../schemas/briefing.schema'
import {
  DEFAULT_WHATSAPP_TEMPLATE,
  DEFAULT_WHATSAPP_OWNER_TEMPLATE,
  fillWhatsAppTemplate,
} from '../services/settings.service'

const publicBookingBodySchema = z.object({
  courtId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  customerName: z.string().min(1).max(100),
  customerPhone: z.string().min(1).max(20),
  customerEmail: z.string().email().optional().or(z.literal('')),
  notes: z.string().max(500).optional(),
})

// Lote: mesmo payload de uma reserva, repetido — usado pela página pública
// quando o cliente escolhe vários horários numa única submissão. O limite
// evita que um cliente mal-intencionado envie um array gigante numa única
// chamada (o rate limit da rota já limita chamadas/minuto, isso limita o
// tamanho de cada chamada).
const publicBookingBatchBodySchema = z
  .array(publicBookingBodySchema)
  .min(1, 'Informe ao menos um horário')
  .max(30, 'Máximo de 30 horários por envio')

type PublicBookingBody = z.infer<typeof publicBookingBodySchema>
type PublicTenant = { id: string; name: string }

// Resultado de uma reserva criada com sucesso — carrega tudo que os
// notificadores (WhatsApp/e-mail) precisam, sem precisar buscar de novo.
interface CreatedBooking {
  booking: Awaited<ReturnType<typeof prisma.booking.create>>
  court: { id: string; name: string }
  totalPrice: number
  bookingDate: Date
  premium: boolean
}

/**
 * Valida e cria uma única reserva pública: checa data/horário, resolve a
 * quadra, confere horário de funcionamento, locações fixas e conflitos de
 * agenda, e insere o Booking numa transação serializable. Usada tanto pela
 * rota de reserva individual quanto pela de lote — a lógica de
 * validação/criação em si não é duplicada entre as duas.
 *
 * Lança um erro com `statusCode` (400/404/409) em qualquer falha de
 * validação/conflito, para o chamador decidir como reportar (resposta única
 * na rota individual, item da lista de resultados na rota em lote).
 */
async function createValidatedPublicBooking(
  tenant: PublicTenant,
  body: PublicBookingBody,
): Promise<CreatedBooking> {
  const [dateYear, dateMonth, dateDay] = body.date.split('-').map(Number)
  const parsedDate = new Date(body.date + 'T00:00:00')
  if (
    parsedDate.getFullYear() !== dateYear ||
    parsedDate.getMonth() + 1 !== dateMonth ||
    parsedDate.getDate() !== dateDay
  ) {
    throw Object.assign(new Error('Data inválida'), { statusCode: 400 })
  }

  if (body.startTime >= body.endTime) {
    throw Object.assign(new Error('Horário de início deve ser anterior ao término'), { statusCode: 400 })
  }

  // Reject bookings for dates already in the past (UTC-date compare is
  // tolerant enough — customers can never book a clearly elapsed day).
  const todayStr = new Date().toISOString().slice(0, 10)
  if (body.date < todayStr) {
    throw Object.assign(new Error('Não é possível agendar em uma data passada'), { statusCode: 400 })
  }

  const court = await prisma.court.findFirst({ where: { id: body.courtId, tenantId: tenant.id, active: true } })
  if (!court) throw Object.assign(new Error('Quadra não encontrada'), { statusCode: 404 })

  const bookingDate = new Date(body.date + 'T00:00:00')
  const dayOfWeek = bookingDate.getDay()

  // O valor cobrado segue as faixas configuradas pela arena (valor próprio da
  // faixa e promoção quando houver); sem faixa, cai no preço da quadra.
  const periods = await getActivePeriods(tenant.id)
  const pricing = resolveBookingPricing(periods, court, dayOfWeek, body.startTime, body.endTime)
  const totalPrice = pricing.totalPrice

  try {
    const booking = await prisma.$transaction(async (tx) => {
      // 1) Estabelecimento aberto neste dia e slot dentro do horário de funcionamento
      const hours = await getDayHours(tenant.id, dayOfWeek)
      if (!hours.active) {
        throw Object.assign(new Error('Estabelecimento fechado neste dia'), { statusCode: 400 })
      }
      if (body.startTime < hours.openTime || body.endTime > hours.closeTime) {
        throw Object.assign(new Error('Horário fora do funcionamento do estabelecimento'), { statusCode: 400 })
      }

      // 2) Slot must not collide with an active fixed rental for this weekday
      const rentals = await tx.rental.findMany({
        where: {
          courtId: body.courtId,
          active: true,
          startDate: { lte: bookingDate },
          OR: [{ endDate: null }, { endDate: { gte: bookingDate } }],
        },
        select: { weekdays: true, slots: true },
      })
      const rentalConflict = rentals.some((r) => {
        let wds: number[] = []
        let rSlots: { startTime: string; endTime: string }[] = []
        try { wds = JSON.parse(r.weekdays); rSlots = JSON.parse(r.slots) } catch { return false }
        if (!wds.includes(dayOfWeek)) return false
        return rSlots.some((rs) => timesOverlap(body.startTime, body.endTime, rs.startTime, rs.endTime))
      })
      if (rentalConflict) {
        throw Object.assign(new Error('Horário reservado para locação fixa'), { statusCode: 409 })
      }

      // 3) Slot must not collide with another booking
      const conflicts = await tx.booking.findMany({
        where: {
          courtId: body.courtId,
          date: bookingDate,
          status: { in: ['CONFIRMED', 'COMPLETED'] },
        },
        select: { startTime: true, endTime: true },
      })
      const hasConflict = conflicts.some((b) =>
        timesOverlap(body.startTime, body.endTime, b.startTime, b.endTime),
      )
      if (hasConflict) {
        throw Object.assign(new Error('Horário já reservado'), { statusCode: 409 })
      }

      return tx.booking.create({
        data: {
          tenantId: tenant.id,
          courtId: body.courtId,
          customerName: body.customerName,
          customerPhone: body.customerPhone,
          customerEmail: body.customerEmail || null,
          date: bookingDate,
          startTime: body.startTime,
          endTime: body.endTime,
          totalPrice,
          premium: pricing.premium,
          periodLabel: pricing.periodLabel,
          notes: body.notes,
          status: 'CONFIRMED',
          source: 'PUBLIC',
        },
      })
    }, { isolationLevel: 'Serializable' })

    return { booking, court: { id: court.id, name: court.name }, totalPrice, bookingDate, premium: pricing.premium }
  } catch (err: unknown) {
    const e = err as { code?: string; statusCode?: number; message?: string }
    if (e.code === 'P2034') {
      throw Object.assign(new Error('Horário já reservado'), { statusCode: 409 })
    }
    throw err
  }
}

// Auto-cadastro do cliente na plataforma — fire-and-forget, best-effort.
// Deduplica pelo telefone (comparando só os dígitos significativos).
// Roda em uma transação serializable para evitar que duas reservas quase
// simultâneas do mesmo cliente novo criem cadastros duplicados.
function autoRegisterClient(tenant: PublicTenant, customerName: string, customerPhone: string): void {
  const phoneDigits = customerPhone.replace(/\D/g, '')
  const parts = customerName.trim().split(/\s+/)
  const firstName = parts[0]
  const lastName = parts.slice(1).join(' ')
  prisma.$transaction(async (tx) => {
    const clients = await tx.client.findMany({ where: { tenantId: tenant.id }, select: { phone: true } })
    const exists = clients.some(
      (c) => c.phone && c.phone.replace(/\D/g, '').slice(-8) === phoneDigits.slice(-8),
    )
    if (exists) return
    await tx.client.create({
      data: { tenantId: tenant.id, firstName, lastName, phone: customerPhone },
    })
  }, { isolationLevel: 'Serializable' })
    .catch((err) => console.error('[Cliente] Erro no auto-cadastro:', err))
}

function formatDatePtBR(date: Date): string {
  const d = date.getDate().toString().padStart(2, '0')
  const m = (date.getMonth() + 1).toString().padStart(2, '0')
  const y = date.getFullYear()
  return `${d}/${m}/${y}`
}

function brl(v: number): string {
  return v.toFixed(2).replace('.', ',')
}

interface ConfirmedItem {
  customerName: string
  customerPhone: string
  courtName: string
  date: Date
  startTime: string
  endTime: string
  totalPrice: number
  premium: boolean
}

// Mensagem consolidada ao cliente, usada pela rota em lote (que pode
// confirmar vários horários numa única chamada). O template configurável
// pelo tenant (DEFAULT_WHATSAPP_TEMPLATE/fillWhatsAppTemplate) é pensado
// para 1 horário só; aqui listamos todos os horários confirmados no lote
// numa única mensagem, em vez de reaplicar o template e mandar N mensagens.
function buildConsolidatedCustomerMessage(customerName: string, arenaName: string, items: ConfirmedItem[]): string {
  const multiple = items.length > 1
  const lines = items.map((i) =>
    `🎾 *${i.courtName}* — 📅 ${formatDatePtBR(i.date)} — ⏰ ${i.startTime} às ${i.endTime}` +
    (i.totalPrice > 0 ? ` — R$ ${brl(i.totalPrice)}` : '') +
    (i.premium ? ' — ⭐ Horário nobre' : ''),
  )
  const total = items.reduce((s, i) => s + i.totalPrice, 0)
  return (
    `✅ *${multiple ? 'Agendamentos confirmados!' : 'Agendamento confirmado!'}*\n\n` +
    `Olá, *${customerName}*! ${multiple ? 'Seus horários foram confirmados' : 'Seu horário foi confirmado'} na *${arenaName}*:\n\n` +
    lines.join('\n') +
    (multiple && total > 0 ? `\n\n💰 *Total geral:* R$ ${brl(total)}` : '') +
    `\n\nQualquer dúvida, entre em contato com a arena. Até lá! 👋`
  )
}

function buildConsolidatedOwnerMessage(arenaName: string, items: ConfirmedItem[]): string {
  const multiple = items.length > 1
  const lines = items.map((i) =>
    `👤 *${i.customerName}* — 🎾 ${i.courtName} — 📅 ${formatDatePtBR(i.date)} — ⏰ ${i.startTime} às ${i.endTime}` +
    (i.premium ? ' — ⭐ Horário nobre' : ''),
  )
  return (
    `🔔 *${multiple ? 'Novos agendamentos!' : 'Novo agendamento!'}*\n\n` +
    `${multiple ? `${items.length} reservas foram feitas` : 'Uma nova reserva foi feita'} pelo link de agendamento da *${arenaName}*:\n\n` +
    lines.join('\n')
  )
}

export async function publicRoutes(app: FastifyInstance) {
  // GET /api/public/booking/:slug — tenant info + courts for self-booking page
  app.get('/booking/:slug', async (request, reply) => {
    const { slug } = request.params as { slug: string }
    const tenant = await prisma.tenant.findUnique({
      where: { bookingSlug: slug },
      select: { id: true, name: true, active: true },
    })
    if (!tenant || !tenant.active) return reply.status(404).send({ message: 'Página não encontrada' })

    const courts = await prisma.court.findMany({
      where: { tenantId: tenant.id, active: true },
      select: { id: true, name: true, type: true, pricePerSlot: true, slotMinutes: true, imageUrl: true, description: true },
      orderBy: { name: 'asc' },
    })

    return reply.send({ tenant: { name: tenant.name }, courts })
  })

  // GET /api/public/booking/:slug/availability — available slots for a court on a date
  app.get('/booking/:slug/availability', async (request, reply) => {
    const { slug } = request.params as { slug: string }
    const { courtId, date } = request.query as { courtId?: string; date?: string }

    if (!courtId || !date) return reply.status(400).send({ message: 'courtId e date são obrigatórios' })

    const tenant = await prisma.tenant.findUnique({ where: { bookingSlug: slug }, select: { id: true, active: true } })
    if (!tenant || !tenant.active) return reply.status(404).send({ message: 'Não encontrado' })

    const court = await prisma.court.findFirst({ where: { id: courtId, tenantId: tenant.id, active: true } })
    if (!court) return reply.status(404).send({ message: 'Quadra não encontrada' })

    const availability = await courtsApi.getCourtAvailability(courtId, date, { publicMode: true })
    return reply.send(availability)
  })

  // POST /api/public/booking/:slug — create a booking without auth.
  // Rate limit rígido: evita spam de reservas (e de mensagens WhatsApp).
  app.post('/booking/:slug', { config: { rateLimit: { max: 8, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { slug } = request.params as { slug: string }
    const body = publicBookingBodySchema.parse(request.body)

    const tenant = await prisma.tenant.findUnique({ where: { bookingSlug: slug }, select: { id: true, name: true, active: true } })
    if (!tenant || !tenant.active) return reply.status(404).send({ message: 'Não encontrado' })

    try {
      const { booking, court, totalPrice, bookingDate } = await createValidatedPublicBooking(tenant, body)

      autoRegisterClient(tenant, body.customerName, body.customerPhone)

      // Notificação WhatsApp — fire-and-forget, não bloqueia a resposta
      const [day, month, year] = [
        bookingDate.getDate().toString().padStart(2, '0'),
        (bookingDate.getMonth() + 1).toString().padStart(2, '0'),
        bookingDate.getFullYear(),
      ]

      prisma.tenantBranding.findUnique({
        where: { tenantId: tenant.id },
        select: { whatsappTemplate: true, whatsappOwnerTemplate: true, whatsappOwnerNumber: true },
      })
        .then(async (branding) => {
          const vars = {
            nome: body.customerName,
            arena: tenant.name,
            quadra: court.name,
            data: `${day}/${month}/${year}`,
            horario: `${body.startTime} às ${body.endTime}`,
            total: totalPrice.toFixed(2).replace('.', ','),
          }
          // Confirmação ao cliente
          const confirmation = fillWhatsAppTemplate(branding?.whatsappTemplate ?? DEFAULT_WHATSAPP_TEMPLATE, vars)
          await sendWhatsApp(tenant.id, body.customerPhone, confirmation)
          // Aviso ao dono da arena (se configurado)
          if (branding?.whatsappOwnerNumber) {
            const ownerMsg = fillWhatsAppTemplate(branding.whatsappOwnerTemplate ?? DEFAULT_WHATSAPP_OWNER_TEMPLATE, vars)
            await sendWhatsApp(tenant.id, branding.whatsappOwnerNumber, ownerMsg)
          }
        })
        .catch((err) => console.error('[WhatsApp] Erro ao notificar agendamento:', err))

      // Notificação por e-mail (cliente + dono) — best-effort, não bloqueia.
      void notifyNewBookingEmail({
        tenantId: tenant.id,
        customerName: body.customerName,
        customerEmail: body.customerEmail || null,
        courtName: court.name,
        date: bookingDate,
        startTime: body.startTime,
        endTime: body.endTime,
        totalPrice,
      })

      return reply.status(201).send(booking)
    } catch (err: unknown) {
      const e = err as { statusCode?: number; message?: string }
      return reply.status(e.statusCode ?? 500).send({ message: e.message ?? 'Erro interno' })
    }
  })

  // POST /api/public/booking/:slug/batch — creates several bookings from one
  // submission (customer picking multiple time slots at once). Each item is
  // validated/created independently (partial success is expected — e.g. one
  // slot gets taken between page load and submit), but notifications are
  // consolidated into a single WhatsApp message per customer instead of one
  // per booking. Rate limit is lower than the single-booking route since one
  // call now covers several reservations.
  app.post('/booking/:slug/batch', { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { slug } = request.params as { slug: string }
    const items = publicBookingBatchBodySchema.parse(request.body)

    const tenant = await prisma.tenant.findUnique({ where: { bookingSlug: slug }, select: { id: true, name: true, active: true } })
    if (!tenant || !tenant.active) return reply.status(404).send({ message: 'Não encontrado' })

    type ItemResult =
      | { ok: true; startTime: string; endTime: string; booking: Awaited<ReturnType<typeof prisma.booking.create>> }
      | { ok: false; startTime: string; endTime: string; message: string }

    const results: ItemResult[] = []
    const confirmed: ConfirmedItem[] = []
    const registeredPhones = new Set<string>()

    for (const body of items) {
      try {
        const { booking, court, totalPrice, bookingDate, premium } = await createValidatedPublicBooking(tenant, body)

        results.push({ ok: true, startTime: body.startTime, endTime: body.endTime, booking })
        confirmed.push({
          customerName: body.customerName,
          customerPhone: body.customerPhone,
          courtName: court.name,
          date: bookingDate,
          startTime: body.startTime,
          endTime: body.endTime,
          totalPrice,
          premium,
        })

        // Auto-cadastro do cliente — uma vez por telefone único no lote (o
        // lote normalmente representa um único cliente escolhendo vários
        // horários, então repetir por item seria trabalho redundante).
        if (!registeredPhones.has(body.customerPhone)) {
          registeredPhones.add(body.customerPhone)
          autoRegisterClient(tenant, body.customerName, body.customerPhone)
        }

        // Notificação por e-mail — mesma lógica do endpoint individual,
        // best-effort e por reserva (só o WhatsApp é consolidado).
        void notifyNewBookingEmail({
          tenantId: tenant.id,
          customerName: body.customerName,
          customerEmail: body.customerEmail || null,
          courtName: court.name,
          date: bookingDate,
          startTime: body.startTime,
          endTime: body.endTime,
          totalPrice,
        })
      } catch (err: unknown) {
        const e = err as { statusCode?: number; message?: string }
        results.push({ ok: false, startTime: body.startTime, endTime: body.endTime, message: e.message ?? 'Erro interno' })
      }
    }

    // WhatsApp consolidado — fire-and-forget, não bloqueia a resposta. Uma
    // mensagem por cliente (agrupado por telefone) e uma única mensagem pro
    // dono cobrindo todas as reservas confirmadas no lote.
    if (confirmed.length > 0) {
      prisma.tenantBranding.findUnique({
        where: { tenantId: tenant.id },
        select: { whatsappOwnerNumber: true },
      })
        .then(async (branding) => {
          const byPhone = new Map<string, ConfirmedItem[]>()
          for (const c of confirmed) {
            const list = byPhone.get(c.customerPhone) ?? []
            list.push(c)
            byPhone.set(c.customerPhone, list)
          }
          for (const [phone, customerItems] of byPhone) {
            const message = buildConsolidatedCustomerMessage(customerItems[0].customerName, tenant.name, customerItems)
            await sendWhatsApp(tenant.id, phone, message)
          }
          if (branding?.whatsappOwnerNumber) {
            const ownerMessage = buildConsolidatedOwnerMessage(tenant.name, confirmed)
            await sendWhatsApp(tenant.id, branding.whatsappOwnerNumber, ownerMessage)
          }
        })
        .catch((err) => console.error('[WhatsApp] Erro ao notificar agendamentos em lote:', err))
    }

    return reply.status(200).send({ results })
  })

  // GET /api/public/presence/:id — resumo do agendamento para a página de confirmação
  app.get('/presence/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    const booking = await prisma.booking.findUnique({
      where: { id },
      select: {
        id: true, customerName: true, date: true, startTime: true, endTime: true,
        status: true, presenceConfirmedAt: true,
        court: { select: { name: true } },
      },
    })
    if (!booking) return reply.status(404).send({ message: 'Agendamento não encontrado' })

    return reply.send({
      customerName: booking.customerName,
      courtName: booking.court.name,
      date: booking.date.toISOString().slice(0, 10),
      startTime: booking.startTime,
      endTime: booking.endTime,
      status: booking.status,
      confirmed: !!booking.presenceConfirmedAt,
    })
  })

  // POST /api/public/presence/:id — cliente confirma presença ou avisa que não vai
  app.post('/presence/:id', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const { confirm } = request.body as { confirm?: boolean }

    const booking = await prisma.booking.findUnique({ where: { id }, select: { id: true, status: true } })
    if (!booking) return reply.status(404).send({ message: 'Agendamento não encontrado' })

    if (confirm) {
      // Só faz sentido confirmar presença enquanto o agendamento seguir válido
      if (booking.status !== 'CONFIRMED') {
        return reply.status(409).send({ message: `Não é possível confirmar presença: agendamento está ${booking.status}` })
      }
      // Mantém o agendamento e registra a confirmação de presença
      await prisma.booking.update({ where: { id }, data: { presenceConfirmedAt: new Date() } })
      return reply.send({ ok: true, result: 'confirmed' })
    }

    // Cliente não vai comparecer: marca como NO_SHOW (libera o horário na agenda)
    const allowed = VALID_STATUS_TRANSITIONS[booking.status] ?? []
    if (!allowed.includes('NO_SHOW')) {
      return reply.status(409).send({ message: `Não é possível marcar como não compareceu: agendamento está ${booking.status}` })
    }
    await prisma.booking.update({ where: { id }, data: { status: 'NO_SHOW' } })
    return reply.send({ ok: true, result: 'no_show' })
  })

  // GET /api/public/briefing/:token — resumo do lead + os templates ATIVOS
  // (CADASTRO/TECNICO) com seus fields + quais types o lead já respondeu.
  app.get('/briefing/:token', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { token } = request.params as { token: string }
    return reply.send(await briefingService.getPublicBriefingData(token))
  })

  // POST /api/public/briefing/:token/:type — lead envia as respostas de um
  // dos dois templates ativos (type: cadastro|tecnico na URL).
  app.post('/briefing/:token/:type', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { token, type } = request.params as { token: string; type: string }
    const parsedType = briefingTypeParamSchema.parse(type)
    const answers = submitBriefingSchema.parse(request.body)

    const lead = await briefingService.getLeadByBriefingToken(token)
    const response = await briefingService.submitResponse(lead.id, parsedType, answers)
    return reply.status(201).send(response)
  })
}
