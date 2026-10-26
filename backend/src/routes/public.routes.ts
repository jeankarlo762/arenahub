import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { prisma } from '../config/database'
import * as courtsApi from '../services/court.service'
import * as barService from '../services/bar.service'
import { timesOverlap, timeToMinutes, minutesToTime, closingTimeToMinutes } from '../utils/date'
import { sendMessage as sendWhatsApp } from '../services/whatsapp.service'
import { notifyNewBookingEmail } from '../services/email.service'
import { getDayHours } from '../services/business-hours.service'
import { resolveBookingPricing, TimePeriodDTO } from '../services/time-period.service'
import { getShiftsForCourt, findShiftForTime, getBufferForTime } from '../services/shift.service'
import { getCourtSlotPriceMap } from '../services/court-slot-price.service'
import { VALID_STATUS_TRANSITIONS, assertNotRotating } from '../services/booking.service'
import { joinRotatingSession } from '../services/rotating.service'
import { findOrCreateClientByPhone } from '../services/client.service'
import { isValidBrPhone } from '../utils/phone'
import { hasBlockingRentalConflict } from '../services/rental.service'
import { verifyWebhookToken } from '../services/whatsapp-cloud.service'
import {
  listCourtDiscountPromotions,
  pickPromotionForSlot,
  applyPromotionToSlotPrice,
  listActivePromotions,
  resolveCoupon,
  redeemCoupon,
} from '../services/marketing.service'
import * as landingPageService from '../services/landing-page.service'
import * as arenaLogoService from '../services/arena-logo.service'
import { submitSiteLead } from '../services/crm-lead-forward.service'
import { landingSiteFilesRoutes } from './landing-site-files.routes'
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
  // Telefone obrigatório — usado pra identificar/vincular o cliente (ver
  // findOrCreateClientByPhone) — exige DDD + número (10-11 dígitos), mesma
  // regra do formulário público.
  customerPhone: z.string().max(25).refine(
    isValidBrPhone,
    'Telefone incompleto — informe DDD + número',
  ),
  customerEmail: z.string().email().optional().or(z.literal('')),
  notes: z.string().max(500).optional(),
  // Cupom de desconto (Marketing). No envio em lote, o cupom do primeiro item
  // vale para a soma da reserva inteira.
  couponCode: z.string().max(24).optional().nullable(),
})

const publicRotatingBodySchema = z.object({
  courtId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  customerName: z.string().trim().min(1).max(100),
  customerPhone: z.string().max(25).refine(isValidBrPhone, 'Telefone incompleto — informe DDD + número'),
  friends: z.array(z.string().trim().min(1, 'Informe o nome do amigo').max(100)).max(19, 'Máximo de 19 amigos por inscrição').default([]),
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
  // Envio em lote (vários horários no mesmo request): quantos deles caem no
  // mesmo turno deste item, calculado pelo chamador sobre o lote inteiro —
  // sem isso, cada item seria validado isoladamente e nunca veria 2+.
  // Mapa chave-do-turno → quantos horários do lote caem nele.
  shiftCountOverride?: number | Record<string, number>,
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

  // Faixas de horário foram removidas — preço/promoção agora só vêm dos
  // Turnos (abaixo). `periods` fica vazio pra não quebrar a assinatura de
  // resolveBookingPricing, que continua aceitando-o.
  const periods: TimePeriodDTO[] = []
  // Preço individual por horário de início (Configurações → Horários).
  const slotOverrides = await getCourtSlotPriceMap(court.id)
  // Promoções do Marketing que valem nesta quadra/dia entram no mesmo cálculo,
  // para cobrar exatamente o valor que a página exibiu.
  const courtPromotions = await listCourtDiscountPromotions(tenant.id, court.id, body.date)
  // Turnos (Manhã/Tarde/Noite) que valem pra esta quadra — a promoção de cada
  // um só prevalece quando a reserva cobre exatamente 2 horários dentro dele.
  const shifts = await getShiftsForCourt({ id: court.id, tenantId: tenant.id, enabledShiftKeys: court.enabledShiftKeys })
  assertNotRotating(shifts, body.startTime, body.endTime)
  const pricing = resolveBookingPricing(
    periods, court, dayOfWeek, body.startTime, body.endTime,
    (slotPricing, slotStart) => applyPromotionToSlotPrice(slotPricing, pickPromotionForSlot(courtPromotions, slotStart)),
    slotOverrides,
    shifts,
    shiftCountOverride,
  )
  const totalPrice = pricing.totalPrice

  // Vincula o cliente pelo telefone (best-effort): casa com um cadastro
  // existente ou cria um novo — um erro aqui não pode derrubar a reserva.
  let clientId: string | null = null
  try {
    clientId = await findOrCreateClientByPhone(tenant.id, body.customerPhone, body.customerName)
  } catch (err) {
    console.error('[Booking] Erro ao vincular cliente pelo telefone:', err)
  }

  try {
    const booking = await prisma.$transaction(async (tx) => {
      // 1) Quadra aberta neste dia e slot dentro do horário dela (turnos que atende)
      const hours = await getDayHours(tenant.id, dayOfWeek, court)
      if (!hours.active) {
        throw Object.assign(new Error('Estabelecimento fechado neste dia'), { statusCode: 400 })
      }
      // "00:00" no fechamento = meia-noite (fim do dia) — comparar em
      // minutos, nunca como string, senão "00:00" perde de qualquer horário.
      if (timeToMinutes(body.startTime) < timeToMinutes(hours.openTime) || timeToMinutes(body.endTime) > closingTimeToMinutes(hours.closeTime)) {
        throw Object.assign(new Error('Horário fora do funcionamento do estabelecimento'), { statusCode: 400 })
      }

      // 2) Slot must not collide with an active fixed rental for this weekday
      // (mensalista com mensalidade vencida sem pagamento libera o horário —
      // ver hasBlockingRentalConflict).
      if (await hasBlockingRentalConflict(tx, body.courtId, dayOfWeek, body.startTime, body.endTime, bookingDate)) {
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
      // O intervalo do TURNO de cada reserva existente estende a janela
      // ocupada dela (não o do novo horário sendo checado).
      const hasConflict = conflicts.some((b) =>
        timesOverlap(body.startTime, body.endTime, b.startTime, b.endTime, getBufferForTime(shifts, b.startTime)),
      )
      if (hasConflict) {
        throw Object.assign(new Error('Horário já reservado'), { statusCode: 409 })
      }

      return tx.booking.create({
        data: {
          tenantId: tenant.id,
          courtId: body.courtId,
          clientId,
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

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

interface AppliedCoupon {
  code: string
  discountPercent: number
  discountAmount: number
  totalBefore: number
  totalAfter: number
}

/**
 * Aplica um cupom às reservas recém-criadas: valida contra a soma delas,
 * distribui o desconto proporcionalmente (a última reserva absorve o
 * arredondamento) e registra o uso uma única vez.
 *
 * Lança o erro do cupom quando ele não vale — quem chama decide se derruba a
 * resposta ou apenas informa que o desconto não foi aplicado.
 */
async function applyCouponToBookings(
  tenantId: string,
  code: string,
  bookings: { id: string; totalPrice: number }[],
  customer: { name: string; phone: string },
): Promise<AppliedCoupon> {
  const totalBefore = round2(bookings.reduce((sum, b) => sum + b.totalPrice, 0))
  const resolved = await resolveCoupon(tenantId, code, totalBefore)

  await prisma.$transaction(async (tx) => {
    let remaining = resolved.discountAmount
    for (let i = 0; i < bookings.length; i++) {
      const booking = bookings[i]
      const isLast = i === bookings.length - 1
      const share = isLast
        ? remaining
        : Math.min(remaining, round2((resolved.discountAmount * booking.totalPrice) / (totalBefore || 1)))
      remaining = round2(remaining - share)

      await tx.booking.update({
        where: { id: booking.id },
        data: {
          couponCode: resolved.code,
          discountAmount: share,
          totalPrice: round2(booking.totalPrice - share),
        },
      })
    }

    await redeemCoupon(tenantId, resolved.id, {
      bookingId: bookings[0]?.id ?? null,
      customerName: customer.name,
      customerPhone: customer.phone,
      amount: resolved.discountAmount,
    }, tx)
  })

  return {
    code: resolved.code,
    discountPercent: resolved.discountPercent,
    discountAmount: resolved.discountAmount,
    totalBefore,
    totalAfter: resolved.finalAmount,
  }
}

export async function publicRoutes(app: FastifyInstance) {
  // Arquivos do site estático importado para a landing page (/site-files/:slug/*, /site-preview/:token/*)
  await landingSiteFilesRoutes(app)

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
      select: {
        id: true, name: true, type: true, pricePerSlot: true, slotMinutes: true, slotInterval: true, imageUrl: true, description: true,
        photos: { select: { id: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
      },
      orderBy: { name: 'asc' },
    })

    // Mesma cor de destaque e logo escolhidos na Landing Page (módulo à
    // parte) — reaproveitados aqui pra cada arena ter o link de agendamento
    // com a própria identidade em vez do vermelho/ícone padrão do ArenaHub.
    // Sem Landing Page configurada ainda, cai no padrão de sempre (null).
    const landingPage = await prisma.landingPage.findUnique({
      where: { tenantId: tenant.id },
      select: {
        themeColor: true, whatsapp: true, address: true,
        assets: { where: { kind: 'LOGO' }, select: { id: true }, take: 1 },
      },
    })

    return reply.send({
      tenant: {
        name: tenant.name,
        themeColor: landingPage?.themeColor ?? null,
        logoId: landingPage?.assets[0]?.id ?? null,
        // Contato da Landing Page — o cabeçalho do agendamento mostra o
        // endereço e um botão de WhatsApp quando a arena preencheu.
        whatsapp: landingPage?.whatsapp ?? null,
        address: landingPage?.address ?? null,
      },
      courts,
    })
  })

  // GET /api/public/court-photos/:id — bytes da foto da quadra. Pública de
  // propósito: é a mesma imagem exibida no link de agendamento, e o <img> do
  // painel não consegue enviar o header de autenticação.
  app.get('/court-photos/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    const photo = await courtsApi.getCourtPhotoRaw(id)
    if (!photo) return reply.status(404).send({ message: 'Foto não encontrada' })

    return reply
      .header('Content-Type', photo.mimeType)
      .header('Cache-Control', 'public, max-age=31536000, immutable')
      // O helmet manda Cross-Origin-Resource-Policy: same-origin por padrão em
      // toda resposta — bloqueia o <img> do painel (outro subdomínio) e do
      // link público de carregar essa imagem. Essa rota é intencionalmente
      // pública e feita pra ser embutida em qualquer origem.
      .header('Cross-Origin-Resource-Policy', 'cross-origin')
      .send(photo.data)
  })

  // GET /api/public/arena-logos/:id — bytes da logo da arena (seletor da barra lateral). Pública pelo mesmo
  // motivo de /court-photos/:id; cada envio gera um id novo, então o cache longo é seguro.
  app.get('/arena-logos/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    const logo = await arenaLogoService.getLogoRaw(id)
    if (!logo) return reply.status(404).send({ message: 'Logo não encontrada' })

    return reply
      .header('Content-Type', logo.mimeType)
      .header('Cache-Control', 'public, max-age=31536000, immutable')
      .header('Cross-Origin-Resource-Policy', 'cross-origin')
      .send(logo.data)
  })

  // GET /api/public/bar-product-photos/:id — bytes da foto do produto do bar.
  // Mesmo motivo de /court-photos/:id: o <img> do painel não manda header de
  // autenticação, então a rota que serve os bytes precisa ser pública.
  app.get('/bar-product-photos/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    const photo = await barService.getProductPhotoRaw(id)
    if (!photo) return reply.status(404).send({ message: 'Foto não encontrada' })

    return reply
      .header('Content-Type', photo.mimeType)
      .header('Cache-Control', 'public, max-age=31536000, immutable')
      .header('Cross-Origin-Resource-Policy', 'cross-origin')
      .send(photo.data)
  })

  // GET /api/public/site/:slug — conteúdo público da landing page da arena
  // (módulo Landing Page, distinto do link de agendamento). Só devolve algo
  // se estiver publicada e o tenant ativo.
  app.get('/site/:slug', async (request, reply) => {
    const { slug } = request.params as { slug: string }
    const page = await landingPageService.getPublicLandingPage(slug)
    if (!page) return reply.status(404).send({ message: 'Página não encontrada' })
    return reply.send(page)
  })

  // POST /api/public/site/:slug/event — registra 1 visita ou 1 clique no CTA
  // da landing page pública, pro admin acompanhar em Landing Page (aba do
  // painel). Fire-and-forget do lado do front — nunca deve travar a
  // navegação do visitante, então aqui só valida e grava, sem side effects.
  const landingEventSchema = z.object({ type: z.enum(['VIEW', 'CTA_CLICK']) })
  app.post('/site/:slug/event', async (request, reply) => {
    const { slug } = request.params as { slug: string }
    const parsed = landingEventSchema.safeParse(request.body)
    if (!parsed.success) return reply.status(400).send({ message: 'Tipo de evento inválido' })
    const recorded = await landingPageService.recordLandingPageEvent(slug, parsed.data.type)
    if (!recorded) return reply.status(404).send({ message: 'Página não encontrada' })
    return reply.status(204).send()
  })

  // GET /api/public/landing-photos/:id — bytes da imagem da landing page.
  // Mesmo motivo de /court-photos/:id: pública de propósito, servida direto
  // pro <img> sem header de autenticação.
  app.get('/landing-photos/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    const asset = await landingPageService.getAssetRaw(id)
    if (!asset) return reply.status(404).send({ message: 'Imagem não encontrada' })

    return reply
      .header('Content-Type', asset.mimeType)
      .header('Cache-Control', 'public, max-age=31536000, immutable')
      .header('Cross-Origin-Resource-Policy', 'cross-origin')
      .send(asset.data)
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

  // POST /api/public/booking/:slug/validate-coupon — confere o cupom digitado
  // pelo cliente antes de confirmar a reserva (mostra o desconto na tela).
  app.post('/booking/:slug/validate-coupon', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { slug } = request.params as { slug: string }
    const { code, amount } = z.object({
      code: z.string().min(1, 'Informe o cupom').max(24),
      amount: z.coerce.number().min(0).default(0),
    }).parse(request.body)

    const tenant = await prisma.tenant.findUnique({ where: { bookingSlug: slug }, select: { id: true, active: true } })
    if (!tenant || !tenant.active) return reply.status(404).send({ message: 'Não encontrado' })

    try {
      const resolved = await resolveCoupon(tenant.id, code, amount)
      return reply.send({
        valid: true,
        code: resolved.code,
        description: resolved.description,
        discountPercent: resolved.discountPercent,
        discountAmount: resolved.discountAmount,
        finalAmount: resolved.finalAmount,
      })
    } catch (err: unknown) {
      const e = err as { statusCode?: number; message?: string }
      return reply.status(e.statusCode ?? 400).send({ valid: false, message: e.message ?? 'Cupom inválido' })
    }
  })

  // GET /api/public/booking/:slug/promotions — promoções que valem hoje (ou na
  // data informada), para o cliente ver na página de agendamento.
  app.get('/booking/:slug/promotions', async (request, reply) => {
    const { slug } = request.params as { slug: string }
    const { date } = request.query as { date?: string }

    const tenant = await prisma.tenant.findUnique({ where: { bookingSlug: slug }, select: { id: true, active: true } })
    if (!tenant || !tenant.active) return reply.status(404).send({ message: 'Não encontrado' })

    const promotions = await listActivePromotions(date, tenant.id)
    return reply.send(
      promotions.map((p) => ({
        id: p.id,
        name: p.name,
        type: p.type,
        scope: p.scope,
        description: p.description,
        discountPercent: p.discountPercent ? Number(p.discountPercent) : null,
        bundlePrice: p.bundlePrice ? Number(p.bundlePrice) : null,
        buyQuantity: p.buyQuantity,
        getQuantity: p.getQuantity,
        startTime: p.startTime,
        endTime: p.endTime,
        recurring: p.recurring,
        items: p.items.map((i) => ({
          name: i.barProduct?.name ?? i.court?.name ?? null,
          role: i.role,
          quantity: i.quantity,
        })),
      })),
    )
  })

  // POST /api/public/booking/:slug — create a booking without auth.
  // Rotativo: inscrição numa sessão rotativa (valor por pessoa, limite de
  // vagas). Quem se inscreve pode levar amigos informando só o nome.
  app.post('/booking/:slug/rotating', { config: { rateLimit: { max: 8, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { slug } = request.params as { slug: string }
    const body = publicRotatingBodySchema.parse(request.body)
    const tenant = await prisma.tenant.findUnique({ where: { bookingSlug: slug }, select: { id: true, active: true } })
    if (!tenant || !tenant.active) return reply.status(404).send({ message: 'Não encontrado' })
    const result = await joinRotatingSession({ ...body, tenantId: tenant.id, source: 'PUBLIC' })
    return reply.status(201).send(result)
  })

  // Rate limit rígido: evita spam de reservas (e de mensagens WhatsApp).
  app.post('/booking/:slug', { config: { rateLimit: { max: 8, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { slug } = request.params as { slug: string }
    const body = publicBookingBodySchema.parse(request.body)

    const tenant = await prisma.tenant.findUnique({ where: { bookingSlug: slug }, select: { id: true, name: true, active: true } })
    if (!tenant || !tenant.active) return reply.status(404).send({ message: 'Não encontrado' })

    try {
      const { booking, court, totalPrice: fullPrice, bookingDate } = await createValidatedPublicBooking(tenant, body)

      // Cupom: aplicado depois da reserva existir. Se o cupom não valer, a
      // reserva continua de pé pelo valor cheio e o cliente é avisado.
      let coupon: AppliedCoupon | null = null
      let couponError: string | null = null
      if (body.couponCode) {
        try {
          coupon = await applyCouponToBookings(
            tenant.id, body.couponCode,
            [{ id: booking.id, totalPrice: fullPrice }],
            { name: body.customerName, phone: body.customerPhone },
          )
        } catch (err: unknown) {
          couponError = (err as { message?: string }).message ?? 'Cupom inválido'
        }
      }
      const totalPrice = coupon ? coupon.totalAfter : fullPrice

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

      return reply.status(201).send({ ...booking, totalPrice, coupon, couponError })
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
    // Reservas criadas no lote — o cupom vale para a soma delas, uma vez só.
    const createdBookings: { id: string; totalPrice: number }[] = []

    // Turnos (Manhã/Tarde/Noite): cada item do lote vira uma reserva
    // independente, mas a promoção de um turno só prevalece com 2+ horários
    // dentro dele NO MESMO envio — conta aqui, por quadra+turno, antes do
    // loop (a validação de cada item roda isolada e não veria os outros).
    // Um item pode cobrir vários horários seguidos (a página junta 10:00 e
    // 11:00 numa reserva só, 10:00–12:00), então a contagem percorre cada
    // horário dentro do intervalo do item, no passo da duração da quadra.
    // Cada quadra pode ter as próprias faixas (Configurações → Horários) —
    // a contagem usa as faixas/turnos DA quadra de cada item.
    const courtIds = [...new Set(items.map((b) => b.courtId))]
    const lotCourts = await prisma.court.findMany({
      where: { id: { in: courtIds }, tenantId: tenant.id },
      select: { id: true, slotMinutes: true, enabledShiftKeys: true },
    })
    const courtSteps = new Map(lotCourts.map((c) => [c.id, c.slotMinutes > 0 ? c.slotMinutes : 60] as const))
    const courtShifts = new Map(
      await Promise.all(
        lotCourts.map(async (c) => [c.id, await getShiftsForCourt({ id: c.id, tenantId: tenant.id, enabledShiftKeys: c.enabledShiftKeys })] as const),
      ),
    )
    const shiftCountByCourtDay = new Map<string, Record<string, number>>()
    for (const body of items) {
      const step = courtSteps.get(body.courtId) ?? 60
      const shifts = courtShifts.get(body.courtId) ?? []
      const dayKey = `${body.courtId}|${body.date}`
      const counts = shiftCountByCourtDay.get(dayKey) ?? {}
      for (let t = timeToMinutes(body.startTime); t < timeToMinutes(body.endTime); t += step) {
        const shift = findShiftForTime(shifts, minutesToTime(t))
        if (shift) counts[shift.key] = (counts[shift.key] ?? 0) + 1
      }
      shiftCountByCourtDay.set(dayKey, counts)
    }

    for (const body of items) {
      try {
        const shiftCounts = shiftCountByCourtDay.get(`${body.courtId}|${body.date}`) ?? {}
        const { booking, court, totalPrice, bookingDate, premium } = await createValidatedPublicBooking(tenant, body, shiftCounts)

        results.push({ ok: true, startTime: body.startTime, endTime: body.endTime, booking })
        createdBookings.push({ id: booking.id, totalPrice })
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

    // Cupom do lote: validado contra a soma das reservas confirmadas e
    // distribuído entre elas. O cupom vem no primeiro item do envio.
    const batchCouponCode = items.find((i) => i.couponCode)?.couponCode
    let coupon: AppliedCoupon | null = null
    let couponError: string | null = null
    if (batchCouponCode && createdBookings.length > 0) {
      try {
        coupon = await applyCouponToBookings(tenant.id, batchCouponCode, createdBookings, {
          name: items[0].customerName,
          phone: items[0].customerPhone,
        })
      } catch (err: unknown) {
        couponError = (err as { message?: string }).message ?? 'Cupom inválido'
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

    return reply.status(200).send({ results, coupon, couponError })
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

  // POST /api/public/leads — formulário "Tenho interesse" do site público.
  // O comercial fica no CRM MK: o lead é repassado para o funil de lá. Se o CRM
  // não responder, o lead fica guardado aqui e é reenviado depois (nunca se perde).
  // Limites iguais aos do CRM, para nada ser recusado lá depois de aceito aqui.
  app.post('/leads', { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }, async (request, reply) => {
    const body = z.object({
      contactName: z.string().min(1, 'Nome obrigatório').max(120),
      arenaName: z.string().min(1, 'Nome da arena obrigatório').max(120),
      address: z.string().max(200).optional(),
      phone: z.string().min(1, 'Telefone obrigatório').max(30),
      email: z.string().trim().email('E-mail inválido').max(120, 'E-mail muito longo'),
    }).parse(request.body)

    const { id } = await submitSiteLead(body, (err) => request.log.error({ err }, 'Falha ao repassar o lead do site para o CRM; guardado para reenvio'))
    return reply.status(201).send({ ok: true, id })
  })

  // Webhook da API oficial do WhatsApp (Meta Cloud API) — endpoint único
  // (Meta não suporta uma URL por tenant), configurado uma vez no App
  // Dashboard da MK. GET faz o handshake de verificação (hub.challenge); POST
  // recebe eventos de status/mensagem — por ora só aceita e ignora (mesma
  // profundidade que o Baileys tem hoje, que também não rastreia entrega).
  app.get('/whatsapp-cloud-webhook', async (request, reply) => {
    const query = request.query as { 'hub.mode'?: string; 'hub.verify_token'?: string; 'hub.challenge'?: string }
    const valid = query['hub.mode'] === 'subscribe' && (await verifyWebhookToken(query['hub.verify_token'] ?? ''))
    if (!valid) return reply.status(403).send({ error: true, message: 'Verify token inválido' })
    return reply.status(200).send(query['hub.challenge'] ?? '')
  })

  app.post('/whatsapp-cloud-webhook', { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } }, async (_request, reply) => {
    return reply.status(200).send({ received: true })
  })
}
