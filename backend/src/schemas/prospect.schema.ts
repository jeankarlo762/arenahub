import { z } from 'zod'

export const PROSPECT_STATUSES = ['PROSPECT', 'CONTACTED', 'NOT_INTERESTED', 'CONVERTED'] as const

export const createProspectSchema = z.object({
  arenaName: z.string().min(1, 'Nome da arena obrigatório'),
  state: z.string().max(2).nullable().optional(),
  city: z.string().max(120).nullable().optional(),
  address: z.string().max(300).nullable().optional(),
  contactName: z.string().max(120).nullable().optional(),
  whatsapp: z.string().min(1, 'WhatsApp obrigatório'),
  instagram: z.string().max(120).nullable().optional(),
  website: z.string().max(300).nullable().optional(),
  googleMapsUrl: z.string().max(500).nullable().optional(),
  sports: z.string().max(300).nullable().optional(),
  courtsInfo: z.string().max(300).nullable().optional(),
  currentSystem: z.string().max(120).nullable().optional(),
  status: z.enum(PROSPECT_STATUSES).optional(),
  notes: z.string().max(1000).nullable().optional(),
})

export const updateProspectSchema = createProspectSchema.partial()

export const updateProspectStatusSchema = z.object({
  status: z.enum(PROSPECT_STATUSES),
})

export const listProspectsQuerySchema = z.object({
  status: z.enum(PROSPECT_STATUSES).optional(),
  state: z.string().optional(),
  search: z.string().optional(),
})

export type CreateProspectInput = z.infer<typeof createProspectSchema>
export type UpdateProspectInput = z.infer<typeof updateProspectSchema>
