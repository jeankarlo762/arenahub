import { z } from 'zod'

export const createUnitSchema = z.object({
  name: z.string().min(1, 'Nome obrigatório').max(100),
  address: z.string().max(300).optional().nullable(),
})

export const updateUnitSchema = createUnitSchema.partial().extend({
  active: z.boolean().optional(),
})

export type CreateUnitInput = z.infer<typeof createUnitSchema>
export type UpdateUnitInput = z.infer<typeof updateUnitSchema>
