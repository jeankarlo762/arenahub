import { Prisma } from '@prisma/client'
import { prisma, Db } from '../shared/config/database'
import {
  CreateCouponInput,
  UpdateCouponInput,
  CreatePromotionInput,
} from '../schemas/marketing.schema'
import { formatBRL } from '../shared/lib/money'

// ─────────────────────────────────────────────────────────────────────────────
// Cupons
// ─────────────────────────────────────────────────────────────────────────────

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

export async function listCoupons() {
  const coupons = await prisma.coupon.findMany({
    orderBy: [{ active: 'desc' }, { createdAt: 'desc' }],
    include: { _count: { select: { redemptions: true } } },
  })
  return coupons.map(withCouponStatus)
}

/** Situação derivada — o front não precisa recalcular expiração/limite. */
function withCouponStatus<T extends {
  active: boolean
  expiresAt: Date | null
  maxUses: number | null
  usedCount: number
}>(coupon: T) {
  const expired = !!coupon.expiresAt && coupon.expiresAt.getTime() <= Date.now()
  const exhausted = coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses
  const status = !coupon.active ? 'INACTIVE' : expired ? 'EXPIRED' : exhausted ? 'EXHAUSTED' : 'ACTIVE'
  return { ...coupon, expired, exhausted, status }
}

export async function createCoupon(input: CreateCouponInput, client: Db = prisma) {
  try {
    return await client.coupon.create({
      data: {
        code: input.code,
        description: input.description ?? null,
        discountPercent: new Prisma.Decimal(input.discountPercent),
        minAmount: input.minAmount != null ? new Prisma.Decimal(input.minAmount) : null,
        maxDiscount: input.maxDiscount != null ? new Prisma.Decimal(input.maxDiscount) : null,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
        maxUses: input.maxUses ?? null,
        active: input.active,
      },
    })
  } catch (err) {
    if ((err as { code?: string }).code === 'P2002') {
      throw Object.assign(new Error('Já existe um cupom com esse código'), { statusCode: 409 })
    }
    throw err
  }
}

export async function updateCoupon(id: string, input: UpdateCouponInput) {
  await getCoupon(id)

  const data: Prisma.CouponUpdateInput = {}
  if (input.code !== undefined) data.code = input.code
  if (input.description !== undefined) data.description = input.description ?? null
  if (input.discountPercent !== undefined) data.discountPercent = new Prisma.Decimal(input.discountPercent)
  if (input.minAmount !== undefined) data.minAmount = input.minAmount != null ? new Prisma.Decimal(input.minAmount) : null
  if (input.maxDiscount !== undefined) data.maxDiscount = input.maxDiscount != null ? new Prisma.Decimal(input.maxDiscount) : null
  if (input.expiresAt !== undefined) data.expiresAt = input.expiresAt ? new Date(input.expiresAt) : null
  if (input.maxUses !== undefined) data.maxUses = input.maxUses ?? null
  if (input.active !== undefined) data.active = input.active

  try {
    return await prisma.coupon.update({ where: { id }, data })
  } catch (err) {
    if ((err as { code?: string }).code === 'P2002') {
      throw Object.assign(new Error('Já existe um cupom com esse código'), { statusCode: 409 })
    }
    throw err
  }
}

export async function getCoupon(id: string) {
  const coupon = await prisma.coupon.findUnique({
    where: { id },
    include: { _count: { select: { redemptions: true } } },
  })
  if (!coupon) throw Object.assign(new Error('Cupom não encontrado'), { statusCode: 404 })
  return withCouponStatus(coupon)
}

export async function deleteCoupon(id: string) {
  await getCoupon(id)
  await prisma.coupon.delete({ where: { id } })
}

export async function listCouponRedemptions(couponId: string) {
  await getCoupon(couponId)
  return prisma.couponRedemption.findMany({
    where: { couponId },
    orderBy: { createdAt: 'desc' },
    take: 200,
  })
}

/**
 * Estatísticas de uso dos cupons — quantos agendamentos usaram cada um, o
 * desconto total concedido e o faturamento gerado. Conta por Booking (não por
 * CouponRedemption): num lote de vários horários, cada agendamento recebe o
 * couponCode individualmente, então isso reflete "quantos agendamentos" de
 * fato, mesmo quando um único checkout gerou várias reservas.
 */
export async function getCouponStats() {
  const [coupons, bookingAgg] = await Promise.all([
    prisma.coupon.findMany({ orderBy: [{ active: 'desc' }, { createdAt: 'desc' }] }),
    prisma.booking.groupBy({
      by: ['couponCode'],
      where: { couponCode: { not: null }, status: { not: 'CANCELLED' } },
      _count: { id: true },
      _sum: { discountAmount: true, totalPrice: true },
    }),
  ])

  const byCode = new Map(bookingAgg.map((b) => [b.couponCode, b]))

  const perCoupon = coupons.map((c) => withCouponStatus(c)).map((c) => {
    const agg = byCode.get(c.code)
    return {
      id: c.id,
      code: c.code,
      description: c.description,
      discountPercent: Number(c.discountPercent),
      active: c.active,
      status: c.status,
      usedCount: c.usedCount,
      maxUses: c.maxUses,
      expiresAt: c.expiresAt,
      bookingsCount: agg?._count.id ?? 0,
      totalDiscountGiven: round2(Number(agg?._sum.discountAmount ?? 0)),
      totalRevenue: round2(Number(agg?._sum.totalPrice ?? 0)),
    }
  })

  const totals = {
    totalCoupons: coupons.length,
    activeCoupons: coupons.filter((c) => c.active).length,
    totalBookingsWithCoupon: perCoupon.reduce((s, c) => s + c.bookingsCount, 0),
    totalDiscountGiven: round2(perCoupon.reduce((s, c) => s + c.totalDiscountGiven, 0)),
    totalRevenueWithCoupon: round2(perCoupon.reduce((s, c) => s + c.totalRevenue, 0)),
  }

  return { coupons: perCoupon, totals }
}

export interface ResolvedCoupon {
  id: string
  code: string
  description: string | null
  discountPercent: number
  /** Desconto em reais já calculado sobre o valor informado. */
  discountAmount: number
  /** Valor final após o desconto. */
  finalAmount: number
}

/**
 * Valida um cupom para um valor de compra. Usada pelo link público (antes de
 * confirmar) e pela criação da reserva (na hora de cobrar). Lança erro com
 * `statusCode` 404/400 quando o cupom não serve, com a razão em português.
 *
 * Roda fora do contexto de tenant (rota pública), por isso o tenantId é
 * sempre explícito.
 */
export async function resolveCoupon(
  tenantId: string,
  code: string,
  amount: number,
  client: Db = prisma,
): Promise<ResolvedCoupon> {
  const normalized = code.trim().toUpperCase()
  const coupon = await client.coupon.findFirst({ where: { tenantId, code: normalized } })

  if (!coupon || !coupon.active) {
    throw Object.assign(new Error('Cupom inválido'), { statusCode: 404 })
  }
  if (coupon.expiresAt && coupon.expiresAt.getTime() <= Date.now()) {
    throw Object.assign(new Error('Este cupom já expirou'), { statusCode: 400 })
  }
  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
    throw Object.assign(new Error('Este cupom atingiu o limite de usos'), { statusCode: 400 })
  }

  const minAmount = coupon.minAmount ? Number(coupon.minAmount) : 0
  if (minAmount > 0 && amount < minAmount) {
    throw Object.assign(
      new Error(`Este cupom vale para compras a partir de ${formatBRL(minAmount)}`),
      { statusCode: 400 },
    )
  }

  const percent = Number(coupon.discountPercent)
  let discount = round2((amount * percent) / 100)
  const maxDiscount = coupon.maxDiscount ? Number(coupon.maxDiscount) : null
  if (maxDiscount !== null) discount = Math.min(discount, maxDiscount)
  discount = Math.min(discount, amount)

  return {
    id: coupon.id,
    code: coupon.code,
    description: coupon.description,
    discountPercent: percent,
    discountAmount: round2(discount),
    finalAmount: round2(amount - discount),
  }
}

/**
 * Marca o uso do cupom. O incremento é condicional ao limite para que duas
 * reservas simultâneas não estourem `maxUses`.
 */
export async function redeemCoupon(
  tenantId: string,
  couponId: string,
  info: { bookingId?: string | null; customerName?: string | null; customerPhone?: string | null; amount: number },
  client: Db = prisma,
) {
  const coupon = await client.coupon.findFirst({ where: { id: couponId, tenantId }, select: { maxUses: true } })
  if (!coupon) throw Object.assign(new Error('Cupom inválido'), { statusCode: 404 })

  const where: Prisma.CouponWhereInput = { id: couponId, tenantId }
  if (coupon.maxUses !== null) where.usedCount = { lt: coupon.maxUses }

  const updated = await client.coupon.updateMany({ where, data: { usedCount: { increment: 1 } } })
  if (updated.count === 0) {
    throw Object.assign(new Error('Este cupom atingiu o limite de usos'), { statusCode: 400 })
  }

  await client.couponRedemption.create({
    data: {
      tenantId,
      couponId,
      bookingId: info.bookingId ?? null,
      customerName: info.customerName ?? null,
      customerPhone: info.customerPhone ?? null,
      amount: new Prisma.Decimal(info.amount),
    },
  })
}

// ─────────────────────────────────────────────────────────────────────────────
// Promoções
// ─────────────────────────────────────────────────────────────────────────────

export function parseWeekdays(raw: string): number[] {
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((d) => typeof d === 'number' && d >= 0 && d <= 6) : []
  } catch {
    return []
  }
}

const promotionInclude = {
  items: {
    include: {
      barProduct: { select: { id: true, name: true, price: true } },
      court: { select: { id: true, name: true } },
    },
  },
} as const

export async function listPromotions() {
  return prisma.promotion.findMany({
    orderBy: [{ active: 'desc' }, { createdAt: 'desc' }],
    include: promotionInclude,
  })
}

export async function getPromotion(id: string) {
  const promotion = await prisma.promotion.findUnique({ where: { id }, include: promotionInclude })
  if (!promotion) throw Object.assign(new Error('Promoção não encontrada'), { statusCode: 404 })
  return promotion
}

function promotionData(input: CreatePromotionInput) {
  return {
    name: input.name,
    type: input.type,
    scope: input.scope,
    description: input.description ?? null,
    discountPercent: input.discountPercent != null ? new Prisma.Decimal(input.discountPercent) : null,
    bundlePrice: input.bundlePrice != null ? new Prisma.Decimal(input.bundlePrice) : null,
    buyQuantity: input.buyQuantity ?? null,
    getQuantity: input.getQuantity ?? null,
    recurring: input.recurring,
    // Recorrente guarda os dias da semana; temporária guarda o período.
    weekdays: JSON.stringify(input.recurring ? [...new Set(input.weekdays)].sort() : []),
    startDate: !input.recurring && input.startDate ? new Date(input.startDate + 'T00:00:00') : null,
    endDate: !input.recurring && input.endDate ? new Date(input.endDate + 'T00:00:00') : null,
    startTime: input.startTime ?? null,
    endTime: input.endTime ?? null,
    active: input.active,
  }
}

export async function createPromotion(input: CreatePromotionInput) {
  const promotion = await prisma.promotion.create({ data: promotionData(input) })
  await replacePromotionItems(promotion.id, input)
  return getPromotion(promotion.id)
}

export async function updatePromotion(id: string, input: CreatePromotionInput) {
  await getPromotion(id)
  await prisma.promotion.update({ where: { id }, data: promotionData(input) })
  await replacePromotionItems(id, input)
  return getPromotion(id)
}

// Os itens são pequenos e mudam em bloco no formulário — recriar é mais simples
// (e mais previsível) do que diferenciar item a item.
async function replacePromotionItems(promotionId: string, input: CreatePromotionInput) {
  await prisma.promotionItem.deleteMany({ where: { promotionId } })
  if (input.items.length === 0) return

  for (const item of input.items) {
    await prisma.promotionItem.create({
      data: {
        promotionId,
        barProductId: item.barProductId ?? null,
        courtId: item.courtId ?? null,
        role: item.role,
        quantity: item.quantity,
      },
    })
  }
}

export async function deletePromotion(id: string) {
  await getPromotion(id)
  await prisma.promotion.delete({ where: { id } })
}

export async function togglePromotion(id: string, active: boolean) {
  await getPromotion(id)
  return prisma.promotion.update({ where: { id }, data: { active } })
}

type PromotionWindow = {
  active: boolean
  recurring: boolean
  weekdays: string
  startDate: Date | null
  endDate: Date | null
  startTime: string | null
  endTime: string | null
}

/**
 * A promoção vale nesta data (e, se informado, neste horário)?
 * Recorrente → confere o dia da semana. Temporária → confere o período.
 */
export function isPromotionActiveOn(promotion: PromotionWindow, date: Date, time?: string): boolean {
  if (!promotion.active) return false

  if (promotion.recurring) {
    const weekdays = parseWeekdays(promotion.weekdays)
    if (weekdays.length > 0 && !weekdays.includes(date.getDay())) return false
  } else {
    const day = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
    if (promotion.startDate) {
      const start = new Date(promotion.startDate)
      if (day < new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime()) return false
    }
    if (promotion.endDate) {
      const end = new Date(promotion.endDate)
      if (day > new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime()) return false
    }
  }

  if (time) {
    if (promotion.startTime && time < promotion.startTime) return false
    if (promotion.endTime && time >= promotion.endTime) return false
  }

  return true
}

/** Promoções que valem em uma data — usada pelo painel e pelo link público. */
export async function listActivePromotions(dateStr?: string, tenantId?: string) {
  const date = dateStr ? new Date(dateStr + 'T00:00:00') : new Date()
  const promotions = await prisma.promotion.findMany({
    where: { active: true, ...(tenantId ? { tenantId } : {}) },
    include: promotionInclude,
    orderBy: { createdAt: 'desc' },
  })
  return promotions.filter((p) => isPromotionActiveOn(p, date))
}

export interface CourtPromotionDiscount {
  promotionId: string
  name: string
  discountPercent: number
}

export interface CourtDiscountPromotion extends CourtPromotionDiscount {
  startTime: string | null
  endTime: string | null
}

/**
 * Promoções de desconto que valem para uma quadra em uma data — sem olhar o
 * horário ainda, para a disponibilidade carregar isso uma vez só e depois
 * decidir slot a slot com `pickPromotionForSlot`.
 *
 * Considera promoções com alvo COURTS (que listam a quadra) e TIME_SLOTS (que
 * valem para a arena inteira ou só para as quadras listadas).
 */
export async function listCourtDiscountPromotions(
  tenantId: string | null,
  courtId: string,
  dateStr: string,
): Promise<CourtDiscountPromotion[]> {
  if (!tenantId) return []

  const promotions = await prisma.promotion.findMany({
    where: {
      tenantId,
      active: true,
      type: 'DISCOUNT',
      scope: { in: ['COURTS', 'TIME_SLOTS'] },
    },
    include: { items: { select: { courtId: true } } },
  })

  const date = new Date(dateStr + 'T00:00:00')

  return promotions
    .filter((promotion) => {
      if (!isPromotionActiveOn(promotion, date)) return false

      const courtIds = promotion.items.map((i) => i.courtId).filter(Boolean) as string[]
      // COURTS exige a quadra na lista. TIME_SLOTS sem quadras vale para todas.
      if (promotion.scope === 'COURTS' && !courtIds.includes(courtId)) return false
      if (promotion.scope === 'TIME_SLOTS' && courtIds.length > 0 && !courtIds.includes(courtId)) return false

      return (promotion.discountPercent ? Number(promotion.discountPercent) : 0) > 0
    })
    .map((promotion) => ({
      promotionId: promotion.id,
      name: promotion.name,
      discountPercent: Number(promotion.discountPercent),
      startTime: promotion.startTime,
      endTime: promotion.endTime,
    }))
}

/** Maior percentual entre as promoções que cobrem este horário. */
export function pickPromotionForSlot(
  promotions: CourtDiscountPromotion[],
  startTime: string,
): CourtPromotionDiscount | null {
  let best: CourtPromotionDiscount | null = null
  for (const promotion of promotions) {
    if (promotion.startTime && startTime < promotion.startTime) continue
    if (promotion.endTime && startTime >= promotion.endTime) continue
    if (!best || promotion.discountPercent > best.discountPercent) {
      best = {
        promotionId: promotion.promotionId,
        name: promotion.name,
        discountPercent: promotion.discountPercent,
      }
    }
  }
  return best
}

/**
 * Melhor promoção de desconto para um horário específico. Usada quando a
 * reserva é criada, para cobrar o mesmo valor que foi exibido.
 */
export async function resolveCourtPromotion(
  tenantId: string | null,
  courtId: string,
  dateStr: string,
  startTime: string,
): Promise<CourtPromotionDiscount | null> {
  const promotions = await listCourtDiscountPromotions(tenantId, courtId, dateStr)
  return pickPromotionForSlot(promotions, startTime)
}

/**
 * Aplica o desconto da promoção sobre o valor já resolvido pelas faixas de
 * horário. Só vale se realmente deixar o horário mais barato — uma promoção
 * nunca encarece nem se soma a uma promoção de faixa melhor.
 */
export function applyPromotionToSlotPrice<
  T extends { price: number; basePrice: number; promo: boolean; promoLabel: string | null },
>(
  pricing: T,
  promotion: CourtPromotionDiscount | null,
): T {
  if (!promotion) return pricing

  const discounted = round2(pricing.basePrice * (1 - promotion.discountPercent / 100))
  if (discounted >= pricing.price) return pricing

  return {
    ...pricing,
    price: discounted,
    promo: true,
    promoLabel: promotion.name,
  }
}
