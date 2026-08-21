import { z } from 'zod'

export const createPlayerSchema = z.object({
  name: z.string().min(1, 'Nome obrigatório').max(100),
  age: z.number().int().min(0).max(120).optional().nullable(),
  photo: z.string().max(500_000, 'Imagem muito grande').optional().nullable(),
})

export const updatePlayerSchema = createPlayerSchema.partial()

export const playerFiltersSchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
})

export type CreatePlayerInput = z.infer<typeof createPlayerSchema>
export type UpdatePlayerInput = z.infer<typeof updatePlayerSchema>
export type PlayerFilters = z.infer<typeof playerFiltersSchema>
