// ─── Cupons ────────────────────────────────────────────────────────────────

export type CouponStatus = 'ACTIVE' | 'INACTIVE' | 'EXPIRED' | 'EXHAUSTED'

export interface Coupon {
  id: string
  code: string
  description: string | null
  discountPercent: number
  minAmount: number | null
  maxDiscount: number | null
  expiresAt: string | null
  maxUses: number | null
  usedCount: number
  active: boolean
  /** Derivados pelo backend — o front não recalcula expiração/limite. */
  expired: boolean
  exhausted: boolean
  status: CouponStatus
  _count?: { redemptions: number }
  createdAt: string
}

export interface CouponInput {
  code: string
  description?: string | null
  discountPercent: number
  minAmount?: number | null
  maxDiscount?: number | null
  expiresAt?: string | null
  maxUses?: number | null
  active: boolean
}

export interface CouponRedemption {
  id: string
  couponId: string
  bookingId: string | null
  customerName: string | null
  customerPhone: string | null
  amount: number
  createdAt: string
}

// ─── Promoções ─────────────────────────────────────────────────────────────

export type PromotionType = 'DISCOUNT' | 'BUNDLE' | 'BUY_X_GET_Y'
export type PromotionScope = 'BAR_PRODUCTS' | 'COURTS' | 'TIME_SLOTS'

export interface PromotionItem {
  id?: string
  barProductId?: string | null
  courtId?: string | null
  role: 'BUY' | 'GET'
  quantity: number
  barProduct?: { id: string; name: string; price: number } | null
  court?: { id: string; name: string } | null
}

export interface Promotion {
  id: string
  name: string
  type: PromotionType
  scope: PromotionScope
  description: string | null
  discountPercent: number | null
  bundlePrice: number | null
  buyQuantity: number | null
  getQuantity: number | null
  recurring: boolean
  /** JSON com os dias da semana (0=domingo) quando recorrente. */
  weekdays: string
  startDate: string | null
  endDate: string | null
  startTime: string | null
  endTime: string | null
  active: boolean
  items: PromotionItem[]
  createdAt: string
}

export interface PromotionInput {
  name: string
  type: PromotionType
  scope: PromotionScope
  description?: string | null
  discountPercent?: number | null
  bundlePrice?: number | null
  buyQuantity?: number | null
  getQuantity?: number | null
  recurring: boolean
  weekdays: number[]
  startDate?: string | null
  endDate?: string | null
  startTime?: string | null
  endTime?: string | null
  active: boolean
  items: { barProductId?: string | null; courtId?: string | null; role: 'BUY' | 'GET'; quantity: number }[]
}

export const PROMOTION_TYPE_LABELS: Record<PromotionType, string> = {
  DISCOUNT: 'Desconto',
  BUNDLE: 'Venda casada',
  BUY_X_GET_Y: 'Compre e leve',
}

export const PROMOTION_SCOPE_LABELS: Record<PromotionScope, string> = {
  BAR_PRODUCTS: 'Itens do bar',
  COURTS: 'Quadras',
  TIME_SLOTS: 'Horários',
}

export const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

export function parseWeekdays(raw: string): number[] {
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as number[]) : []
  } catch {
    return []
  }
}
