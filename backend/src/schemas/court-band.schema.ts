import { z } from 'zod'
import { timeToMinutes, closingTimeToMinutes } from '../utils/date'
import { SHIFT_PROMO_SLOT_COUNT } from '../services/shift.service'

const time = z.string().regex(/^\d{2}:\d{2}$/, 'Horário inválido (HH:MM)')

export const courtBandSchema = z.object({
  name: z.string().trim().min(1, 'Nome da faixa obrigatório').max(40),
  startTime: time,
  endTime: time,
  active: z.boolean().default(true),
  premium: z.boolean().default(false),
  price: z.number().min(0).nullable().optional().transform((v) => v ?? null),
  promoPrice: z.number().min(0).nullable().optional().transform((v) => v ?? null),
  promoLabel: z.string().max(60).nullable().optional().transform((v) => (v?.trim() ? v.trim() : null)),
  intervalMinutes: z.number().int().min(5, 'Intervalo mínimo de 5 min').max(240).nullable().optional().transform((v) => v ?? null),
  cleanupMinutes: z.number().int().min(0).max(120).default(0),
}).refine((b) => timeToMinutes(b.startTime) < closingTimeToMinutes(b.endTime), {
  message: 'Horário final deve ser depois do inicial',
  path: ['endTime'],
}).refine((b) => b.promoPrice === null || b.price === null || b.promoPrice < b.price * SHIFT_PROMO_SLOT_COUNT, {
  message: `Valor da promoção deve ser menor que ${SHIFT_PROMO_SLOT_COUNT} horários no valor da faixa`,
  path: ['promoPrice'],
})

export type CourtBandInput = z.infer<typeof courtBandSchema>

export const setCourtBandsSchema = z.object({
  bands: z.array(courtBandSchema).max(12, 'No máximo 12 faixas por quadra'),
})

export const courtIdParamSchema = z.object({ courtId: z.string().min(1) })
