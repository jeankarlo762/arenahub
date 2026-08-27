import { z } from 'zod'

export const upsertCourtSlotPriceSchema = z.object({
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM'),
  price: z.number().min(0, 'Preço deve ser >= 0'),
})

export const deleteCourtSlotPriceSchema = z.object({
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM'),
})

export type UpsertCourtSlotPriceInput = z.infer<typeof upsertCourtSlotPriceSchema>
export type DeleteCourtSlotPriceInput = z.infer<typeof deleteCourtSlotPriceSchema>
