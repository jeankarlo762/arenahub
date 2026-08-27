import api from './axios'
import type {
  Coupon,
  CouponInput,
  CouponRedemption,
  Promotion,
  PromotionInput,
} from '../types/marketing'

// ---------- Cupons ----------
export async function listCoupons(): Promise<Coupon[]> {
  const res = await api.get<Coupon[]>('/marketing/coupons')
  return res.data
}

export async function createCoupon(input: CouponInput): Promise<Coupon> {
  const res = await api.post<Coupon>('/marketing/coupons', input)
  return res.data
}

export async function updateCoupon(id: string, input: Partial<CouponInput>): Promise<Coupon> {
  const res = await api.put<Coupon>(`/marketing/coupons/${id}`, input)
  return res.data
}

export async function deleteCoupon(id: string): Promise<void> {
  await api.delete(`/marketing/coupons/${id}`)
}

export async function listCouponRedemptions(id: string): Promise<CouponRedemption[]> {
  const res = await api.get<CouponRedemption[]>(`/marketing/coupons/${id}/redemptions`)
  return res.data
}

export interface CouponStatsEntry {
  id: string
  code: string
  description: string | null
  discountPercent: number
  active: boolean
  status: 'ACTIVE' | 'INACTIVE' | 'EXPIRED' | 'EXHAUSTED'
  usedCount: number
  maxUses: number | null
  expiresAt: string | null
  /** Quantidade de agendamentos que usaram esse cupom. */
  bookingsCount: number
  totalDiscountGiven: number
  totalRevenue: number
}

export interface CouponStats {
  coupons: CouponStatsEntry[]
  totals: {
    totalCoupons: number
    activeCoupons: number
    totalBookingsWithCoupon: number
    totalDiscountGiven: number
    totalRevenueWithCoupon: number
  }
}

export async function getCouponStats(): Promise<CouponStats> {
  const res = await api.get<CouponStats>('/marketing/coupons/stats')
  return res.data
}

// ---------- Promoções ----------
export async function listPromotions(): Promise<Promotion[]> {
  const res = await api.get<Promotion[]>('/marketing/promotions')
  return res.data
}

export async function listActivePromotions(date?: string): Promise<Promotion[]> {
  const res = await api.get<Promotion[]>('/marketing/promotions/active', { params: date ? { date } : undefined })
  return res.data
}

export async function createPromotion(input: PromotionInput): Promise<Promotion> {
  const res = await api.post<Promotion>('/marketing/promotions', input)
  return res.data
}

export async function updatePromotion(id: string, input: PromotionInput): Promise<Promotion> {
  const res = await api.put<Promotion>(`/marketing/promotions/${id}`, input)
  return res.data
}

export async function togglePromotion(id: string, active: boolean): Promise<Promotion> {
  const res = await api.patch<Promotion>(`/marketing/promotions/${id}/active`, { active })
  return res.data
}

export async function deletePromotion(id: string): Promise<void> {
  await api.delete(`/marketing/promotions/${id}`)
}
