import axios from 'axios'
import { PublicBriefingData, BriefingAnswers, BriefingTemplateType } from '../types/briefing'

export const publicApi = axios.create({
  baseURL: import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/api` : '/api',
})

export interface PublicBookingItem {
  courtId: string
  date: string
  startTime: string
  endTime: string
  customerName: string
  customerPhone: string
  customerEmail?: string
  totalPrice: number
  /** Cupom de desconto — enviado no primeiro item, vale para o lote inteiro. */
  couponCode?: string
}

// Per-item outcome of a batch booking submission — mirrors what the backend
// returns so the UI can keep distinguishing confirmed vs. failed slots.
export interface BatchBookingItemResult {
  ok: boolean
  startTime: string
  endTime: string
  message?: string
}

// Creates several bookings from one submission (customer picking multiple
// time slots at once). Replaces firing one POST per slot — the backend
// validates/creates each item and sends a single consolidated WhatsApp
// notification instead of one per slot.
export async function createBookingBatch(
  slug: string,
  items: PublicBookingItem[],
): Promise<BatchBookingItemResult[]> {
  const res = await publicApi.post<{ results: BatchBookingItemResult[] }>(`/public/booking/${slug}/batch`, items)
  return res.data.results
}

/** Resultado do cupom aplicado ao lote (o desconto é dividido entre as reservas). */
export interface BatchCouponResult {
  code: string
  discountPercent: number
  discountAmount: number
  totalBefore: number
  totalAfter: number
}

// Igual a createBookingBatch, mas devolve também o que aconteceu com o cupom
// enviado no lote (aplicado, ou o motivo de não ter valido).
export async function createBookingBatchWithCoupon(
  slug: string,
  items: PublicBookingItem[],
): Promise<{ results: BatchBookingItemResult[]; coupon: BatchCouponResult | null; couponError: string | null }> {
  const res = await publicApi.post<{
    results: BatchBookingItemResult[]
    coupon: BatchCouponResult | null
    couponError: string | null
  }>(`/public/booking/${slug}/batch`, items)
  return res.data
}

// ---------- Briefing público (link enviado pela equipe MK ao lead) ----------

// GET /api/public/briefing/:token — resumo do lead + os templates ATIVOS
// (CADASTRO/TECNICO, cada um pode não existir ainda) + quais types o lead já respondeu.
export async function getBriefing(token: string): Promise<PublicBriefingData> {
  const res = await publicApi.get<PublicBriefingData>(`/public/briefing/${token}`)
  return res.data
}

// POST /api/public/briefing/:token/:type — lead envia as respostas de um dos
// dois templates ativos. `type` vai em minúsculo na URL (o backend
// normaliza pra CADASTRO/TECNICO internamente).
export async function submitBriefing(
  token: string,
  type: BriefingTemplateType,
  answers: BriefingAnswers,
): Promise<{ id: string; submittedAt: string }> {
  const urlType = type.toLowerCase()
  const res = await publicApi.post(`/public/briefing/${token}/${urlType}`, answers)
  return res.data
}

// ---------- Marketing no link público ----------

export interface PublicCouponResult {
  valid: boolean
  code: string
  description: string | null
  discountPercent: number
  discountAmount: number
  finalAmount: number
}

/** Confere o cupom digitado pelo cliente para um total de reserva. */
export async function validateCoupon(
  slug: string,
  code: string,
  amount: number,
): Promise<PublicCouponResult> {
  const res = await publicApi.post<PublicCouponResult>(`/public/booking/${slug}/validate-coupon`, { code, amount })
  return res.data
}

export interface PublicPromotion {
  id: string
  name: string
  type: 'DISCOUNT' | 'BUNDLE' | 'BUY_X_GET_Y'
  scope: 'BAR_PRODUCTS' | 'COURTS' | 'TIME_SLOTS'
  description: string | null
  discountPercent: number | null
  bundlePrice: number | null
  buyQuantity: number | null
  getQuantity: number | null
  startTime: string | null
  endTime: string | null
  recurring: boolean
  items: { name: string | null; role: 'BUY' | 'GET'; quantity: number }[]
}

/** Promoções que valem hoje (ou na data informada) na arena. */
export async function listPublicPromotions(slug: string, date?: string): Promise<PublicPromotion[]> {
  const res = await publicApi.get<PublicPromotion[]>(`/public/booking/${slug}/promotions`, {
    params: date ? { date } : undefined,
  })
  return res.data
}

// ---------- Mensalista no link público ----------

export interface PublicMensalistaSlot {
  startTime: string
  endTime: string
}

export interface PublicMensalistaInput {
  courtId: string
  clientName: string
  clientPhone: string
  contactName2?: string
  clientPhone2?: string
  email?: string
  cpfCnpj?: string
  weekdays: number[]
  slots: PublicMensalistaSlot[]
  startDate: string
  billingType: 'BOLETO' | 'PIX' | 'CREDIT_CARD'
}

export interface PublicMensalistaResult {
  rental: { id: string; clientName: string; courtName: string }
  invoiceUrl?: string | null
  paymentError?: string | null
}

/** Cadastro de mensalista pelo link público — cria a locação e já tenta gerar a cobrança no Asaas. */
export async function createPublicMensalista(
  slug: string,
  data: PublicMensalistaInput,
): Promise<PublicMensalistaResult> {
  const res = await publicApi.post<PublicMensalistaResult>(`/public/booking/${slug}/mensalista`, data)
  return res.data
}
