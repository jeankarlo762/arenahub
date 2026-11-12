import { z } from 'zod'

export const createClientSchema = z.object({
  firstName: z.string().min(1, 'Nome obrigatório'),
  // Sobrenome é opcional: vazio vira '' (clientes criados pelo telefone já ficam assim).
  lastName: z.string().trim().max(100, 'Sobrenome muito longo').optional(),
  phone: z.string().max(20, 'Telefone muito longo').optional(),
})

export const updateClientSchema = createClientSchema.partial()

export const clientFiltersSchema = z.object({
  search: z.string().optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
})

export type CreateClientInput = z.infer<typeof createClientSchema>
export type UpdateClientInput = z.infer<typeof updateClientSchema>
