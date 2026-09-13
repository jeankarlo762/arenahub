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

// Linha vinda da prévia de importação (planilha .csv/.xlsx) — mesmos campos
// de createProspectSchema, mas todos opcionais/soltos (o usuário ainda pode
// editar antes de confirmar) exceto os dois obrigatórios pra virar Prospect.
const importRowSchema = z.object({
  arenaName: z.string().min(1, 'Nome da arena obrigatório').max(200),
  state: z.string().max(2).nullable().optional(),
  city: z.string().max(120).nullable().optional(),
  address: z.string().max(300).nullable().optional(),
  contactName: z.string().max(120).nullable().optional(),
  whatsapp: z.string().min(1, 'WhatsApp obrigatório').max(30),
  instagram: z.string().max(120).nullable().optional(),
  website: z.string().max(300).nullable().optional(),
  googleMapsUrl: z.string().max(500).nullable().optional(),
  sports: z.string().max(300).nullable().optional(),
  courtsInfo: z.string().max(300).nullable().optional(),
  currentSystem: z.string().max(120).nullable().optional(),
})

export const importProspectsSchema = z.object({
  rows: z.array(importRowSchema).min(1, 'Nenhuma linha pra importar').max(5000),
})

export type CreateProspectInput = z.infer<typeof createProspectSchema>
export type UpdateProspectInput = z.infer<typeof updateProspectSchema>
export type ImportProspectsInput = z.infer<typeof importProspectsSchema>
