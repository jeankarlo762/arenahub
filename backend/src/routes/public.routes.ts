import { FastifyInstance, FastifyReply } from 'fastify'
import { z } from 'zod'
import { prisma } from '../shared/config/database'
import * as courtsApi from '../services/court.service'
import * as barService from '../services/bar.service'
import { timesOverlap, timeToMinutes, minutesToTime, closingTimeToMinutes } from '../shared/lib/date'
import { dispatchWhatsApp, bookingVars, money } from '../services/whatsapp-messages.service'
import { notifyNewBookingEmail } from '../services/email.service'
import { getDayHours } from '../services/business-hours.service'
import { resolveBookingPricing, TimePeriodDTO } from '../services/time-period.service'
import { getShiftsForCourt, findShiftForTime, getBufferForTime } from '../services/shift.service'
import { getCourtSlotPriceMap } from '../services/court-slot-price.service'
import { VALID_STATUS_TRANSITIONS, assertNotRotating } from '../services/booking.service'
import { joinRotatingSession } from '../services/rotating.service'
import * as tournamentSignup from '../services/tournament-signup.service'
import { findOrCreateClientByPhone } from '../services/client.service'
import { isValidBrPhone } from '../shared/lib/phone'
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
  ASAAS_QR_EXPIRATION_SECONDS,
  CHECKOUT_TTL_SECONDS,
  asaasPix,
  buildPixCharge,
  createCheckoutCharge,
  discardAsaasQrCode,
  getAsaasAccess,
  getPublicPixSettings,
  listActiveHolds,
  pixCheckout,
  getAsaasPayment,
  type PixCharge,
} from '../modules/pix'
import { formatBRL } from '../shared/lib/money'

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

const publicTournamentSignupSchema = z.object({
  teamName: z.string().trim().max(80).optional(),
  players: z.array(z.string().trim().max(100)).min(1, 'Informe os jogadores').max(30, 'Máximo de 30 jogadores'),
  contactName: z.string().trim().min(1, 'Informe seu nome').max(100),
  contactPhone: z.string().max(25).refine(isValidBrPhone, 'Telefone incompleto — informe DDD + número'),
  couponCode: z.string().trim().max(30).optional(),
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
interface PublicBookingRunOptions {
  /** Só valida e calcula o preço, sem criar a reserva (checkout do Pix). */
  dryRun?: boolean
  /** Checkout do próprio cliente: os horários que ele segura não contam como conflito. */
  ignoreCheckoutId?: string
  /** Texto somado às observações da reserva (ex.: aviso do Pix informado pelo cliente). */
  extraNotes?: string
}

type PublicBookingRun = Omit<CreatedBooking, 'booking'> & { booking: CreatedBooking['booking'] | null }

async function createValidatedPublicBooking(
  tenant: PublicTenant,
  body: PublicBookingBody,
  shiftCountOverride?: number | Record<string, number>,
  opts: Omit<PublicBookingRunOptions, 'dryRun'> = {},
): Promise<CreatedBooking> {
  const run = await runPublicBooking(tenant, body, shiftCountOverride, { ...opts, dryRun: false })
  if (!run.booking) throw new Error('Reserva não criada')
  return { ...run, booking: run.booking }
}

/** Valida um horário do link público e devolve o preço, sem criar a reserva (checkout do Pix). */
async function quotePublicBooking(
  tenant: PublicTenant,
  body: PublicBookingBody,
  shiftCountOverride?: number | Record<string, number>,
  ignoreCheckoutId?: string,
): Promise<{ totalPrice: number; court: { id: string; name: string } }> {
  const run = await runPublicBooking(tenant, body, shiftCountOverride, { dryRun: true, ignoreCheckoutId })
  return { totalPrice: run.totalPrice, court: run.court }
}

async function runPublicBooking(
  tenant: PublicTenant,
  body: PublicBookingBody,
  // Envio em lote (vários horários no mesmo request): quantos deles caem no
  // mesmo turno deste item, calculado pelo chamador sobre o lote inteiro —
  // sem isso, cada item seria validado isoladamente e nunca veria 2+.
  // Mapa chave-do-turno → quantos horários do lote caem nele.
  shiftCountOverride: number | Record<string, number> | undefined,
  opts: PublicBookingRunOptions,
): Promise<PublicBookingRun> {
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
  if (!opts.dryRun) {
    try {
      clientId = await findOrCreateClientByPhone(tenant.id, body.customerPhone, body.customerName)
    } catch (err) {
      console.error('[Booking] Erro ao vincular cliente pelo telefone:', err)
    }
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

      // 4) Horário seguro por outro cliente que está pagando o Pix agora (checkout de 2 minutos).
      const holds = await listActiveHolds(tx, body.courtId, bookingDate, opts.ignoreCheckoutId)
      if (holds.some((h) => timesOverlap(body.startTime, body.endTime, h.startTime, h.endTime))) {
        throw Object.assign(
          new Error('Outra pessoa está finalizando a reserva deste horário. Escolha outro ou tente de novo em 2 minutos.'),
          { statusCode: 409 },
        )
      }

      if (opts.dryRun) return null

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
          notes: [body.notes, opts.extraNotes].filter(Boolean).join('\n') || undefined,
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

/**
 * Quantos horários do lote caem em cada turno, por quadra+dia (chave `courtId|date`).
 */
async function countBatchShifts(tenant: PublicTenant, items: PublicBookingBody[]): Promise<Map<string, Record<string, number>>> {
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
  return shiftCountByCourtDay
}

type BatchItemResult =
  | { ok: true; startTime: string; endTime: string; booking: Awaited<ReturnType<typeof prisma.booking.create>> }
  | { ok: false; startTime: string; endTime: string; message: string }

/**
 * Cria as reservas de um envio em lote do link público (cada item vira uma reserva), aplica o cupom
 * na soma e dispara e-mail/WhatsApp. Usada pelo envio em lote e pela confirmação do checkout do Pix.
 */
async function createPublicBatch(
  tenant: PublicTenant,
  items: PublicBookingBody[],
  opts: Omit<PublicBookingRunOptions, 'dryRun'> = {},
): Promise<{ results: BatchItemResult[]; coupon: AppliedCoupon | null; couponError: string | null; createdBookings: { id: string; totalPrice: number }[] }> {
  const results: BatchItemResult[] = []
  const confirmed: ConfirmedItem[] = []
  // Reservas criadas no lote — o cupom vale para a soma delas, uma vez só.
  const createdBookings: { id: string; totalPrice: number }[] = []
  const shiftCountByCourtDay = await countBatchShifts(tenant, items)

  for (const body of items) {
    try {
      const shiftCounts = shiftCountByCourtDay.get(`${body.courtId}|${body.date}`) ?? {}
      const { booking, court, totalPrice, bookingDate, premium } = await createValidatedPublicBooking(tenant, body, shiftCounts, opts)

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

  // Mensagens de WhatsApp do gatilho "Novo agendamento pelo link" —
  // fire-and-forget. Uma por cliente (agrupado por telefone), com todos os
  // horários dele na variável {agendamentos}.
  if (confirmed.length > 0) {
    const byPhone = new Map<string, ConfirmedItem[]>()
    for (const c of confirmed) byPhone.set(c.customerPhone, [...(byPhone.get(c.customerPhone) ?? []), c])
    for (const [phone, customerItems] of byPhone) {
      const vars = bookingVars(tenant.name, customerItems)
      // Cupom do lote: o total da mensagem já sai com o desconto.
      if (coupon && byPhone.size === 1) vars.total = money(coupon.totalAfter)
      void dispatchWhatsApp(tenant.id, 'BOOKING_CREATED_PUBLIC', phone, vars)
    }
  }

  return { results, coupon, couponError, createdBookings }
}

// Pix da arena (copia e cola + QR Code) da inscrição no rotativo, que é criada antes do pagamento (a
// reserva normal usa o checkout com prazo de 2 minutos). Só existe com "Realizar pagamentos pelo link
// público" ligado e chave cadastrada. Uma falha aqui nunca derruba a inscrição já criada.
async function pixForBooking(tenantId: string, total: number, reference: string): Promise<PixCharge | null> {
  try {
    return await buildPixCharge(tenantId, total, reference)
  } catch (err) {
    console.error('[public] falha ao gerar o Pix da reserva', { tenantId, reference, err })
    return null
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
      select: { id: true, name: true, active: true, brandPrimary: true, logo: { select: { id: true } } },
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

    // Identidade da arena no link: vale a cor primária e a logo definidas na plataforma (Configurações →
    // Estabelecimento → Aparência / logo). Sem elas, cai na cor e na logo da Landing Page e, sem nenhuma,
    // no vermelho/ícone padrão do ArenaHub (null).
    const landingPage = await prisma.landingPage.findUnique({
      where: { tenantId: tenant.id },
      select: {
        themeColor: true, whatsapp: true, address: true,
        assets: { where: { kind: 'LOGO' }, select: { id: true }, take: 1 },
      },
    })
    const landingLogoId = landingPage?.assets[0]?.id
    const logoUrl = tenant.logo
      ? `/api/public/arena-logos/${tenant.logo.id}`
      : landingLogoId ? `/api/public/landing-photos/${landingLogoId}` : null

    return reply.send({
      tenant: {
        name: tenant.name,
        themeColor: tenant.brandPrimary ?? landingPage?.themeColor ?? null,
        // Caminho relativo à API (o front prefixa VITE_API_URL).
        logoUrl,
        // Contato da Landing Page — o cabeçalho do agendamento mostra o
        // endereço e um botão de WhatsApp quando a arena preencheu.
        whatsapp: landingPage?.whatsapp ?? null,
        address: landingPage?.address ?? null,
        // Cobrança via Pix na reserva (sinal em % e se pode pagar no local); null = sem Pix no link.
        payment: await getPublicPixSettings(tenant.id).catch(() => null),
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

  // Torneio: página de inscrição pelo link público (sem pagamento online).
  app.get('/tournament/:slug/:id', async (request, reply) => {
    const { slug, id } = request.params as { slug: string; id: string }
    return reply.send(await tournamentSignup.getPublicTournament(slug, id))
  })
  app.post('/tournament/:slug/:id/coupon', { config: { rateLimit: { max: 15, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { slug, id } = request.params as { slug: string; id: string }
    const { code } = z.object({ code: z.string().trim().min(1, 'Informe o cupom').max(30) }).parse(request.body)
    return reply.send(await tournamentSignup.previewCoupon(slug, id, code))
  })
  app.post('/tournament/:slug/:id/signup', { config: { rateLimit: { max: 6, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { slug, id } = request.params as { slug: string; id: string }
    const body = publicTournamentSignupSchema.parse(request.body)
    return reply.status(201).send(await tournamentSignup.signup(slug, id, body))
  })

  // POST /api/public/booking/:slug — create a booking without auth.
  // Rotativo: inscrição numa sessão rotativa (valor por pessoa, limite de
  // vagas). Quem se inscreve pode levar amigos informando só o nome.
  app.post('/booking/:slug/rotating', { config: { rateLimit: { max: 8, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { slug } = request.params as { slug: string }
    const body = publicRotatingBodySchema.parse(request.body)
    const tenant = await prisma.tenant.findUnique({ where: { bookingSlug: slug }, select: { id: true, name: true, active: true } })
    if (!tenant || !tenant.active) return reply.status(404).send({ message: 'Não encontrado' })
    const result = await joinRotatingSession({ ...body, tenantId: tenant.id, source: 'PUBLIC' })
    // Mensagens de WhatsApp da inscrição (cliente e/ou dono) — não bloqueia.
    void dispatchWhatsApp(tenant.id, 'ROTATING_SIGNUP', body.customerPhone, {
      ...bookingVars(tenant.name, [{
        customerName: body.customerName,
        customerPhone: body.customerPhone,
        date: new Date(body.date + 'T00:00:00'),
        startTime: result.band.startTime,
        endTime: result.band.endTime,
        totalPrice: result.total,
        courtName: result.court.name,
      }]),
      pessoas: String(result.people),
      valor_pessoa: money(result.pricePerPerson),
      amigos: body.friends.map((f) => f.trim()).filter(Boolean).join(', ') || '—',
    })
    const pix = await pixForBooking(tenant.id, result.total, result.bookingId)
    return reply.status(201).send({ ...result, pix })
  })

  // Rate limit rígido: evita spam de reservas (e de mensagens WhatsApp).
  app.post('/booking/:slug', { config: { rateLimit: { max: 8, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { slug } = request.params as { slug: string }
    const body = publicBookingBodySchema.parse(request.body)

    const tenant = await prisma.tenant.findUnique({ where: { bookingSlug: slug }, select: { id: true, name: true, active: true } })
    if (!tenant || !tenant.active) return reply.status(404).send({ message: 'Não encontrado' })

    // Com pagamento pelo link público, a reserva passa pelo checkout do Pix (ver /checkout abaixo).
    const payment = await getPublicPixSettings(tenant.id).catch(() => null)
    if (payment) {
      return reply.status(409).send({ message: 'Esta arena pede o pagamento via Pix para reservar. Atualize a página e tente de novo.' })
    }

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

      // Mensagens de WhatsApp do gatilho — fire-and-forget, não bloqueia a resposta.
      void dispatchWhatsApp(tenant.id, 'BOOKING_CREATED_PUBLIC', body.customerPhone, {
        ...bookingVars(tenant.name, [{
          customerName: body.customerName,
          customerPhone: body.customerPhone,
          date: bookingDate,
          startTime: body.startTime,
          endTime: body.endTime,
          totalPrice,
          courtName: court.name,
          premium: booking.premium,
        }]),
      })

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

    // Pagamento no link público com Pix: o caminho é o checkout (abaixo), em que a reserva só nasce
    // depois do "Pagamento realizado". O lote direto vale só para arenas sem pagamento no link.
    const payment = await getPublicPixSettings(tenant.id).catch(() => null)
    if (payment) {
      return reply.status(409).send({ message: 'Esta arena pede o pagamento via Pix para reservar. Atualize a página e tente de novo.' })
    }

    const { results, coupon, couponError } = await createPublicBatch(tenant, items)
    return reply.status(200).send({ results, coupon, couponError })
  })

  // ─── Checkout com Pix (link público) ─────────────────────────────────────
  // 1) POST checkout: valida os horários, calcula o valor e SEGURA os horários (CHECKOUT_TTL_SECONDS),
  //    devolvendo o Pix (copia e cola + QR) do sinal. Nenhuma reserva é criada aqui.
  // 2) POST checkout/:id/renew: "Gerar novo código" — revalida e renova o prazo com um Pix novo.
  // 3) POST checkout/:id/confirm: botão "Pagamento realizado" / "Já paguei".
  //    - Pix manual (STATIC): cria as reservas na palavra do cliente; o dono confere no extrato.
  //    - Pix automático (ASAAS): o clique NÃO vale como prova — o ArenaHub consulta o Asaas e só cria as
  //      reservas se o Pix caiu; senão responde 202 { status: 'WAITING' }.
  // 4) GET checkout/:id/status: a tela consulta enquanto espera o aviso do Asaas (só lê o banco).
  // 5) POST checkout/:id/cancel: cliente fechou a janela — libera os horários na hora.
  // 6) POST webhooks/asaas/:tenantId: aviso do Asaas de Pix recebido — autenticado pelo token no header e
  //    conferido de novo na API do Asaas antes de confirmar qualquer reserva.

  async function checkoutTenant(slug: string) {
    const tenant = await prisma.tenant.findUnique({ where: { bookingSlug: slug }, select: { id: true, name: true, active: true } })
    return tenant && tenant.active ? tenant : null
  }

  // Valida todos os itens (sem criar) e devolve o total já com cupom. Lança 409/400 com a mensagem.
  async function quoteCheckout(tenant: PublicTenant, items: PublicBookingBody[], ignoreCheckoutId?: string): Promise<number> {
    const shiftCountByCourtDay = await countBatchShifts(tenant, items)
    let total = 0
    for (const item of items) {
      const shiftCounts = shiftCountByCourtDay.get(`${item.courtId}|${item.date}`) ?? {}
      try {
        total += (await quotePublicBooking(tenant, item, shiftCounts, ignoreCheckoutId)).totalPrice
      } catch (err: unknown) {
        const e = err as { statusCode?: number; message?: string }
        throw Object.assign(new Error(`${item.startTime} às ${item.endTime}: ${e.message ?? 'horário indisponível'}`), { statusCode: e.statusCode ?? 409 })
      }
    }
    const couponCode = items.find((i) => i.couponCode)?.couponCode
    if (couponCode) {
      try {
        total = (await resolveCoupon(tenant.id, couponCode, total)).finalAmount
      } catch (err: unknown) {
        throw Object.assign(new Error(`Cupom: ${(err as { message?: string }).message ?? 'inválido'}`), { statusCode: 400 })
      }
    }
    return round2(total)
  }

  type CheckoutRow = NonNullable<Awaited<ReturnType<typeof pixCheckout.findCheckout>>>

  // Gera a cobrança Pix do checkout (no modo Asaas, um QR Code novo na conta do dono) e devolve o que a tela mostra.
  async function issueCharge(tenantId: string, checkout: { id: string; total: number; expiresAt: Date; provider: string }) {
    let issued: Awaited<ReturnType<typeof createCheckoutCharge>>
    try {
      issued = await createCheckoutCharge(tenantId, checkout.total, checkout.id, pixCheckout.checkoutTxid(checkout.id), ASAAS_QR_EXPIRATION_SECONDS)
    } catch (err) {
      console.error('[public] falha ao gerar o Pix do checkout', { tenantId, checkoutId: checkout.id, err })
      throw Object.assign(new Error('Não foi possível gerar o Pix agora. Tente de novo em instantes.'), { statusCode: 502 })
    }
    if (!issued) throw Object.assign(new Error('Pagamento pelo link público indisponível nesta arena'), { statusCode: 400 })
    // A arena trocou o modo do Pix no meio do pagamento: recomeça do zero, com as regras novas.
    if (issued.provider !== checkout.provider) {
      throw Object.assign(new Error('A forma de pagamento desta arena mudou. Faça a reserva de novo.'), { statusCode: 410 })
    }
    await pixCheckout.attachCharge(checkout.id, issued.charge.amount, issued.qrCodeId)
    return {
      checkoutId: checkout.id,
      pix: issued.charge,
      expiresInSeconds: CHECKOUT_TTL_SECONDS,
      expiresAt: checkout.expiresAt,
      autoConfirm: issued.provider === 'ASAAS',
    }
  }

  function sendError(reply: FastifyReply, err: unknown) {
    const e = err as { statusCode?: number; message?: string }
    if (!e.statusCode) throw err
    return reply.status(e.statusCode).send({ message: e.message })
  }

  // Cria as reservas de um checkout (os horários dele não contam como conflito) e grava o resultado.
  async function createCheckoutBookings(tenant: PublicTenant, checkout: CheckoutRow, notes: string) {
    const items = publicBookingBatchBodySchema.parse(checkout.payload)
    const { results, coupon, couponError, createdBookings } = await createPublicBatch(tenant, items, {
      ignoreCheckoutId: checkout.id,
      extraNotes: notes,
    })
    if (createdBookings.length === 0) {
      const first = results.find((r) => !r.ok)
      return { ok: false as const, message: first && !first.ok ? first.message : 'Não foi possível confirmar a reserva' }
    }
    const result = { status: 'CONFIRMED' as const, results, coupon, couponError, paidAmount: checkout.amount ?? null }
    await pixCheckout.finishConfirmation(checkout.id, result)
    return { ok: true as const, result }
  }

  const REFUNDED_MESSAGE = 'O horário não estava mais disponível quando o seu Pix caiu, então o valor foi devolvido para a sua conta. Escolha outro horário.'
  const REFUND_FAILED_MESSAGE = 'O horário não estava mais disponível quando o seu Pix caiu. Fale com a arena para combinar outro horário ou a devolução do valor.'

  type SettleOutcome =
    | { status: 'CONFIRMED'; result: unknown }
    | { status: 'WAITING' | 'BUSY' }
    | { status: 'REFUNDED' | 'REFUND_FAILED'; message: string }

  /**
   * Modo Asaas: confere NA API do Asaas se o Pix de algum QR Code do checkout caiu. Se caiu, cria as
   * reservas; se o horário não está mais livre, estorna o Pix. Idempotente — o webhook e o "Já paguei"
   * podem chegar juntos; só um passa da trava.
   */
  async function settleAsaasCheckout(tenant: PublicTenant, checkout: CheckoutRow): Promise<SettleOutcome> {
    if (checkout.status === 'CONFIRMED') return { status: 'CONFIRMED', result: checkout.result }
    if (checkout.status === 'REFUNDED') return { status: 'REFUNDED', message: REFUNDED_MESSAGE }
    if (checkout.status === 'REFUND_FAILED') return { status: 'REFUND_FAILED', message: REFUND_FAILED_MESSAGE }
    if (checkout.status === 'CONFIRMING') return { status: 'BUSY' }

    const access = await getAsaasAccess(tenant.id)
    if (!access || checkout.pixQrCodeIds.length === 0) return { status: 'WAITING' }
    const payment = await asaasPix.findPaidPayment(access.creds, checkout.pixQrCodeIds, checkout.amount ?? 0)
    if (!payment) return { status: 'WAITING' }

    if (!(await pixCheckout.lockForConfirmation(checkout.id, { allowCancelled: true }))) return { status: 'BUSY' }
    try {
      await pixCheckout.markPaid(checkout.id, payment.id)
      const created = await createCheckoutBookings(
        tenant,
        checkout,
        `Sinal de ${formatBRL(payment.value)} pago via Pix no link público — confirmado pelo Asaas (cobrança ${payment.id}).`,
      )
      if (created.ok) return { status: 'CONFIRMED', result: created.result }

      // Pagou, mas o horário foi pego (ex.: pagou depois de fechar a janela): devolve o dinheiro.
      const refunded = await asaasPix.refund(access.creds, payment.id, 'Horário indisponível — reserva pelo link público')
      await pixCheckout.finishWithRefund(checkout.id, refunded, created.message)
      console.error('[public] Pix pago sem horário livre', { tenantId: tenant.id, checkoutId: checkout.id, paymentId: payment.id, refunded, reason: created.message })
      return refunded ? { status: 'REFUNDED', message: REFUNDED_MESSAGE } : { status: 'REFUND_FAILED', message: REFUND_FAILED_MESSAGE }
    } catch (err) {
      await pixCheckout.releaseConfirmation(checkout.id)
      throw err
    }
  }

  function sendSettleOutcome(reply: FastifyReply, outcome: SettleOutcome) {
    if (outcome.status === 'CONFIRMED') return reply.send(outcome.result)
    if (outcome.status === 'REFUNDED' || outcome.status === 'REFUND_FAILED') {
      return reply.status(409).send({ status: outcome.status, message: outcome.message })
    }
    return reply.status(202).send({
      status: 'WAITING',
      message: 'Ainda não recebemos o seu Pix. Assim que ele cair, a reserva é confirmada aqui automaticamente.',
    })
  }

  app.post('/booking/:slug/checkout', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { slug } = request.params as { slug: string }
    const items = publicBookingBatchBodySchema.parse(request.body)
    const tenant = await checkoutTenant(slug)
    if (!tenant) return reply.status(404).send({ message: 'Não encontrado' })

    try {
      const settings = await getPublicPixSettings(tenant.id)
      if (!settings) {
        throw Object.assign(new Error('Pagamento pelo link público indisponível nesta arena'), { statusCode: 400 })
      }
      const total = await quoteCheckout(tenant, items)
      const slots = items.map((i) => ({ courtId: i.courtId, date: i.date, startTime: i.startTime, endTime: i.endTime }))
      const checkout = await pixCheckout.createCheckout(tenant.id, items, total, slots, settings.autoConfirm ? 'ASAAS' : 'STATIC')
      try {
        return reply.status(201).send(await issueCharge(tenant.id, checkout))
      } catch (err) {
        await pixCheckout.cancelCheckout(tenant.id, checkout.id) // sem Pix, não segura o horário
        throw err
      }
    } catch (err) {
      return sendError(reply, err)
    }
  })

  app.post('/booking/:slug/checkout/:id/renew', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { slug, id } = request.params as { slug: string; id: string }
    const tenant = await checkoutTenant(slug)
    if (!tenant) return reply.status(404).send({ message: 'Não encontrado' })
    const checkout = await pixCheckout.findCheckout(tenant.id, id)
    if (!checkout || checkout.status !== 'PENDING') return reply.status(410).send({ message: 'Este pagamento não está mais disponível. Faça a reserva de novo.' })

    try {
      // O horário pode ter sido pego enquanto o código estava expirado.
      await quoteCheckout(tenant, publicBookingBatchBodySchema.parse(checkout.payload), checkout.id)
      const renewed = await pixCheckout.renewCheckout(checkout.id)
      return reply.send(await issueCharge(tenant.id, renewed))
    } catch (err) {
      return sendError(reply, err)
    }
  })

  app.post('/booking/:slug/checkout/:id/confirm', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { slug, id } = request.params as { slug: string; id: string }
    const tenant = await checkoutTenant(slug)
    if (!tenant) return reply.status(404).send({ message: 'Não encontrado' })
    const checkout = await pixCheckout.findCheckout(tenant.id, id)
    if (!checkout) return reply.status(404).send({ message: 'Pagamento não encontrado' })

    // Pix automático: quem confirma é o Asaas, não o clique.
    if (checkout.provider === 'ASAAS') {
      try {
        return sendSettleOutcome(reply, await settleAsaasCheckout(tenant, checkout))
      } catch (err) {
        console.error('[public] falha ao conferir o Pix no Asaas', { tenantId: tenant.id, checkoutId: checkout.id, err })
        return reply.status(202).send({ status: 'WAITING', message: 'Não conseguimos conferir o pagamento agora. Se você já pagou, aguarde: a reserva é confirmada assim que o Pix for identificado.' })
      }
    }

    // Pix manual: clique duplo / nova tentativa depois de confirmado devolve o mesmo resultado.
    if (checkout.status === 'CONFIRMED' && checkout.result) return reply.send(checkout.result)
    if (checkout.status === 'CANCELLED') return reply.status(410).send({ message: 'Este pagamento foi cancelado. Faça a reserva de novo.' })
    if (!(await pixCheckout.lockForConfirmation(checkout.id))) {
      return reply.status(409).send({ message: 'Já estamos confirmando esta reserva. Aguarde um instante.' })
    }

    try {
      const paid = checkout.amount != null ? formatBRL(checkout.amount) : 'o valor'
      const created = await createCheckoutBookings(tenant, checkout, `Pix de ${paid} informado pelo cliente no link público — conferir no extrato.`)
      if (!created.ok) {
        await pixCheckout.releaseConfirmation(checkout.id)
        return reply.status(409).send({ message: created.message })
      }
      return reply.send(created.result)
    } catch (err) {
      await pixCheckout.releaseConfirmation(checkout.id)
      throw err
    }
  })

  // Consulta barata (só o banco) que a tela faz a cada poucos segundos esperando o aviso do Asaas.
  app.get('/booking/:slug/checkout/:id/status', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { slug, id } = request.params as { slug: string; id: string }
    const tenant = await checkoutTenant(slug)
    if (!tenant) return reply.status(404).send({ message: 'Não encontrado' })
    const checkout = await pixCheckout.findCheckout(tenant.id, id)
    if (!checkout) return reply.status(404).send({ message: 'Pagamento não encontrado' })

    if (checkout.status === 'CONFIRMED' && checkout.result) return reply.send(checkout.result)
    if (checkout.status === 'REFUNDED') return reply.send({ status: 'REFUNDED', message: REFUNDED_MESSAGE })
    if (checkout.status === 'REFUND_FAILED') return reply.send({ status: 'REFUND_FAILED', message: REFUND_FAILED_MESSAGE })
    return reply.send({ status: 'WAITING' })
  })

  app.post('/booking/:slug/checkout/:id/cancel', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { slug, id } = request.params as { slug: string; id: string }
    const tenant = await checkoutTenant(slug)
    if (!tenant) return reply.status(404).send({ message: 'Não encontrado' })
    const cancelled = await pixCheckout.cancelCheckout(tenant.id, id)
    // Apaga os QR Codes do Asaas para não aceitarem mais Pix. Se o cliente já tinha pago, o webhook
    // ainda acha o checkout e reserva (ou estorna).
    for (const qrId of cancelled?.pixQrCodeIds ?? []) void discardAsaasQrCode(tenant.id, qrId)
    return reply.status(204).send()
  })

  // Aviso do Asaas (cadastrado na conta do dono ao conectar). O corpo do aviso NÃO é usado como prova:
  // ele só diz qual QR Code olhar; o pagamento é conferido de novo na API do Asaas.
  app.post('/webhooks/asaas/:tenantId', { config: { rateLimit: { max: 300, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { tenantId } = request.params as { tenantId: string }
    const access = await getAsaasAccess(tenantId).catch(() => null)
    const token = request.headers['asaas-access-token']
    if (!access || !asaasPix.isValidWebhookToken(access.row, typeof token === 'string' ? token : undefined)) {
      return reply.status(401).send({ received: false })
    }

    const body = request.body as { event?: string; payment?: { id?: string; pixQrCodeId?: string | null } } | null
    if (body?.event !== 'PAYMENT_RECEIVED' && body?.event !== 'PAYMENT_CONFIRMED') return reply.send({ received: true })

    let qrCodeId = body.payment?.pixQrCodeId ?? null
    if (!qrCodeId && body.payment?.id) {
      qrCodeId = (await getAsaasPayment(access.creds, body.payment.id).catch(() => null))?.pixQrCodeId ?? null
    }
    // Pix que não veio de um QR Code do link público (outra cobrança da conta): nada a fazer.
    if (!qrCodeId) return reply.send({ received: true })
    const checkout = await pixCheckout.findCheckoutByQrCode(tenantId, qrCodeId)
    if (!checkout) return reply.send({ received: true })

    const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { id: true, name: true } })
    if (!tenant) return reply.send({ received: true })
    try {
      await settleAsaasCheckout(tenant, checkout)
      return reply.send({ received: true })
    } catch (err) {
      // 500 faz o Asaas reenviar o aviso mais tarde.
      request.log.error({ err, tenantId, checkoutId: checkout.id }, 'Falha ao confirmar o Pix do Asaas')
      return reply.status(500).send({ received: false })
    }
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
