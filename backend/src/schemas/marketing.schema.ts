import { z } from 'zod'

// ─── Cupons ────────────────────────────────────────────────────────────────

// O código é sempre normalizado para MAIÚSCULO, sem espaços nas pontas e sem
// espaços internos — é o que o cliente digita no link público.
const couponCode = z
  .string()
  .min(3, 'Código deve ter ao menos 3 caracteres')
  .max(24, 'Código deve ter no máximo 24 caracteres')
  .transform((v) => v.trim().toUpperCase().replace(/\s+/g, ''))
  .refine((v) => /^[A-Z0-9-]+$/.test(v), 'Use apenas letras, números e hífen')

const optionalMoney = z.preprocess(
  (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
  z.number().min(0, 'Valor não pode ser negativo').nullable().optional(),
)

const optionalPositiveInt = z.preprocess(
  (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
  z.number().int().positive('Deve ser maior que zero').nullable().optional(),
)

export const createCouponSchema = z.object({
  code: couponCode,
  description: z.string().max(200).optional().nullable(),
  discountPercent: z.coerce
    .number()
    .gt(0, 'Desconto deve ser maior que zero')
    .max(100, 'Desconto não pode passar de 100%'),
  minAmount: optionalMoney,
  maxDiscount: optionalMoney,
  expiresAt: z.string().datetime().optional().nullable(),
  maxUses: optionalPositiveInt,
  active: z.boolean().default(true),
})

export const updateCouponSchema = createCouponSchema.partial()

// ─── Promoções ─────────────────────────────────────────────────────────────

export const PROMOTION_TYPES = ['DISCOUNT', 'BUNDLE', 'BUY_X_GET_Y'] as const
export const PROMOTION_SCOPES = ['BAR_PRODUCTS', 'COURTS', 'TIME_SLOTS'] as const

const promotionItemSchema = z.object({
  barProductId: z.string().min(1).optional().nullable(),
  courtId: z.string().min(1).optional().nullable(),
  role: z.enum(['BUY', 'GET']).default('BUY'),
  quantity: z.coerce.number().int().positive().default(1),
}).refine((item) => !!item.barProductId || !!item.courtId, {
  message: 'Selecione um produto ou uma quadra',
})

const timeString = z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM')

export const createPromotionSchema = z.object({
  name: z.string().min(1, 'Nome obrigatório').max(80),
  type: z.enum(PROMOTION_TYPES, { errorMap: () => ({ message: 'Tipo de promoção inválido' }) }),
  scope: z.enum(PROMOTION_SCOPES, { errorMap: () => ({ message: 'Alvo da promoção inválido' }) }),
  description: z.string().max(300).optional().nullable(),
  discountPercent: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
    z.number().gt(0, 'Desconto deve ser maior que zero').max(100, 'Máximo 100%').nullable().optional(),
  ),
  bundlePrice: optionalMoney,
  buyQuantity: optionalPositiveInt,
  getQuantity: optionalPositiveInt,
  recurring: z.boolean().default(false),
  weekdays: z.array(z.number().int().min(0).max(6)).default([]),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato AAAA-MM-DD').optional().nullable(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato AAAA-MM-DD').optional().nullable(),
  startTime: timeString.optional().nullable(),
  endTime: timeString.optional().nullable(),
  active: z.boolean().default(true),
  items: z.array(promotionItemSchema).default([]),
})
  // Regras de consistência por tipo — evita promoção salva pela metade.
  .refine((p) => p.type !== 'DISCOUNT' || (p.discountPercent ?? 0) > 0, {
    message: 'Informe o percentual de desconto',
    path: ['discountPercent'],
  })
  .refine((p) => p.type !== 'BUNDLE' || (p.bundlePrice ?? 0) > 0, {
    message: 'Informe o preço do combo',
    path: ['bundlePrice'],
  })
  .refine((p) => p.type !== 'BUNDLE' || p.items.length >= 2, {
    message: 'Venda casada precisa de ao menos 2 itens',
    path: ['items'],
  })
  .refine((p) => p.type !== 'BUY_X_GET_Y' || ((p.buyQuantity ?? 0) > 0 && (p.getQuantity ?? 0) > 0), {
    message: 'Informe quantas unidades o cliente compra e quantas leva',
    path: ['getQuantity'],
  })
  .refine((p) => p.type !== 'BUY_X_GET_Y' || (p.getQuantity ?? 0) > (p.buyQuantity ?? 0), {
    message: 'A quantidade levada deve ser maior que a comprada',
    path: ['getQuantity'],
  })
  // Vigência: ou recorrente com dias marcados, ou período com início e fim.
  .refine((p) => !p.recurring || p.weekdays.length > 0, {
    message: 'Marque ao menos um dia da semana',
    path: ['weekdays'],
  })
  .refine((p) => p.recurring || (!!p.startDate && !!p.endDate), {
    message: 'Informe a data de início e de fim',
    path: ['endDate'],
  })
  .refine((p) => p.recurring || !p.startDate || !p.endDate || p.startDate <= p.endDate, {
    message: 'Data final deve ser igual ou posterior à inicial',
    path: ['endDate'],
  })
  .refine((p) => !p.startTime || !p.endTime || p.startTime < p.endTime, {
    message: 'Horário final deve ser posterior ao inicial',
    path: ['endTime'],
  })
  // Promoção de itens/quadras precisa saber em que ela se aplica. TIME_SLOTS
  // pode valer para a arena inteira (sem quadra específica).
  .refine((p) => p.scope === 'TIME_SLOTS' || p.items.length > 0, {
    message: 'Selecione ao menos um item ou quadra',
    path: ['items'],
  })

export const updatePromotionSchema = createPromotionSchema

export const validateCouponSchema = z.object({
  code: z.string().min(1, 'Informe o cupom').transform((v) => v.trim().toUpperCase()),
  amount: z.coerce.number().min(0).default(0),
})

export type CreateCouponInput = z.infer<typeof createCouponSchema>
export type UpdateCouponInput = z.infer<typeof updateCouponSchema>
export type CreatePromotionInput = z.infer<typeof createPromotionSchema>
export type ValidateCouponInput = z.infer<typeof validateCouponSchema>
