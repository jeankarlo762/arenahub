import axios from 'axios'

export const publicApi = axios.create({
  baseURL: import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/api` : '/api',
})

/** Pix da reserva: copia e cola + QR Code com o valor, direto na chave da arena. */
export interface PixCharge {
  amount: number
  copyPaste: string
  /** Imagem do QR Code (data URL PNG). */
  qrCode: string
  receiverName: string
  /** Valor total da reserva e a porcentagem cobrada agora (amount = total × percent / 100). */
  total: number
  percent: number
}

/** Cobrança via Pix configurada pela arena (null quando o link não cobra no Pix). */
export interface PublicPaymentSettings {
  depositPercent: number
  allowPayAtVenue: boolean
}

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
  /** Cliente escolheu pagar no local (só vale se a arena permitir) — enviado no primeiro item. */
  payAtVenue?: boolean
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
): Promise<BatchBookingResponse> {
  const res = await publicApi.post<BatchBookingResponse>(`/public/booking/${slug}/batch`, items)
  return res.data
}

export interface BatchBookingResponse {
  results: BatchBookingItemResult[]
  coupon: BatchCouponResult | null
  couponError: string | null
}

// ---------- Checkout com Pix (link público) ----------
// O horário fica seguro por alguns minutos enquanto o cliente paga; a reserva só é criada quando
// ele clica em "Pagamento realizado" (confirmPixCheckout).

export interface PixCheckout {
  checkoutId: string
  pix: PixCharge
  /** Prazo para pagar este código, em segundos (o QR expira depois). */
  expiresInSeconds: number
}

export async function startPixCheckout(slug: string, items: PublicBookingItem[]): Promise<PixCheckout> {
  const res = await publicApi.post<PixCheckout>(`/public/booking/${slug}/checkout`, items)
  return res.data
}

/** "Gerar novo código": revalida o horário e devolve um Pix novo com prazo renovado. */
export async function renewPixCheckout(slug: string, checkoutId: string): Promise<PixCheckout> {
  const res = await publicApi.post<PixCheckout>(`/public/booking/${slug}/checkout/${checkoutId}/renew`)
  return res.data
}

/** "Pagamento realizado": cria as reservas. */
export async function confirmPixCheckout(slug: string, checkoutId: string): Promise<BatchBookingResponse & { paidAmount: number | null }> {
  const res = await publicApi.post<BatchBookingResponse & { paidAmount: number | null }>(`/public/booking/${slug}/checkout/${checkoutId}/confirm`)
  return res.data
}

/** Cliente fechou o pagamento: libera o horário na hora. */
export async function cancelPixCheckout(slug: string, checkoutId: string): Promise<void> {
  await publicApi.post(`/public/booking/${slug}/checkout/${checkoutId}/cancel`)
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

// Rotativo: inscrição numa sessão rotativa (valor por pessoa). Amigos entram
// só com o nome; cada participante paga a própria vaga na arena.
export interface RotatingSignup {
  courtId: string
  date: string
  startTime: string
  customerName: string
  customerPhone: string
  friends: string[]
}

export interface RotatingSignupResult {
  bookingId: string
  court: { id: string; name: string }
  band: { name: string; startTime: string; endTime: string }
  pricePerPerson: number
  people: number
  total: number
  /** Pix com o valor da inscrição, quando a arena cobra via Pix no link público. */
  pix?: PixCharge | null
}

export async function joinRotating(slug: string, data: RotatingSignup): Promise<RotatingSignupResult> {
  const res = await publicApi.post<RotatingSignupResult>(`/public/booking/${slug}/rotating`, data)
  return res.data
}
