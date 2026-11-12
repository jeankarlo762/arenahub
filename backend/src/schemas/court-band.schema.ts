import { z } from 'zod'
import { timeToMinutes, closingTimeToMinutes } from '../shared/lib/date'
import { SHIFT_PROMO_SLOT_COUNT } from '../services/shift.service'

const time = z.string().regex(/^\d{2}:\d{2}$/, 'Horário inválido (HH:MM)')

export const courtBandSchema = z.object({
  name: z.string().trim().min(1, 'Nome da faixa obrigatório').max(40),
  startTime: time,
  endTime: time,
  active: z.boolean().default(true),
  premium: z.boolean().default(false),
  // O preço vem só da faixa (não existe mais valor padrão da quadra na tela).
  price: z.number({ required_error: 'Informe o valor da faixa', invalid_type_error: 'Informe o valor da faixa' }).min(0),
  promoPrice: z.number().min(0).nullable().optional().transform((v) => v ?? null),
  promoLabel: z.string().max(60).nullable().optional().transform((v) => (v?.trim() ? v.trim() : null)),
  intervalMinutes: z.number().int().min(5, 'Intervalo mínimo de 5 min').max(240).nullable().optional().transform((v) => v ?? null),
  cleanupMinutes: z.number().int().min(0).max(120).default(0),
  // Faixa rotativa: a faixa inteira é uma sessão; price = valor POR PESSOA.
  rotating: z.boolean().default(false),
  capacity: z.number().int().min(1, 'Limite mínimo de 1 pessoa').max(500).nullable().optional().transform((v) => v ?? null),
}).refine((b) => timeToMinutes(b.startTime) < closingTimeToMinutes(b.endTime), {
  message: 'Horário final deve ser depois do inicial',
  path: ['endTime'],
}).refine((b) => b.promoPrice === null || b.promoPrice < b.price * SHIFT_PROMO_SLOT_COUNT, {
  message: `Valor da promoção deve ser menor que ${SHIFT_PROMO_SLOT_COUNT} horários no valor da faixa`,
  path: ['promoPrice'],
})

export type CourtBandInput = z.infer<typeof courtBandSchema>

export const setCourtBandsSchema = z.object({
  bands: z.array(courtBandSchema).max(12, 'No máximo 12 faixas por quadra'),
})

export const courtIdParamSchema = z.object({ courtId: z.string().min(1) })

// Modo "mesmas faixas para todas as quadras" (flag court_specific_bands
// desligada): uma duração e um conjunto de faixas aplicados a todas.
export const setSharedBandsSchema = z.object({
  slotMinutes: z.number().int().min(5).max(600),
  bands: z.array(courtBandSchema).max(12, 'No máximo 12 faixas'),
})
