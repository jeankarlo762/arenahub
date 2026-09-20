import { z } from 'zod'

export const STATUS_SITE = ['sem_nada', 'so_link_rede', 'redireciona_rede', 'site_proprio'] as const
export const STATUS_CONTATO = ['nao_contatado', 'contatado', 'negociando', 'fechado', 'recusado'] as const

export const createNichoSchema = z.object({
  nome: z.string().trim().min(1, 'Nome do nicho obrigatório').max(80),
})

export const buscarLeadsSchema = z.object({
  nichoId: z.string().min(1, 'Nicho obrigatório'),
  cidades: z.string().trim().min(1, 'Informe ao menos uma cidade').max(300),
})

export const listLeadsQuerySchema = z.object({
  nichoId: z.string().min(1, 'nichoId obrigatório'),
  statusSite: z.enum(STATUS_SITE).optional(),
  status: z.enum(STATUS_CONTATO).optional(),
})

export const RESPONSAVEIS = ['Max', 'Jean'] as const

export const exportLeadsQuerySchema = z.object({
  nichoId: z.string().min(1).optional(),
  statusSite: z.enum(STATUS_SITE).optional(),
  status: z.enum(STATUS_CONTATO).optional(),
  responsavel: z.enum(RESPONSAVEIS).optional(),
})

export const buscasRecentesQuerySchema = z.object({
  nichoId: z.string().min(1, 'Nicho obrigatório'),
  cidades: z.string().trim().min(1).max(300),
})

// Edição parcial de um lead: status de contato, anotação e responsável.
export const updateLeadSchema = z
  .object({
    status: z.enum(STATUS_CONTATO),
    notes: z.string().max(2000).nullable(),
    responsavel: z.enum(RESPONSAVEIS).nullable(),
  })
  .partial()
  .refine((d) => Object.keys(d).length > 0, 'Nada pra atualizar')

export const bulkResponsavelSchema = z.object({
  ids: z.array(z.string().min(1)).min(1, 'Selecione ao menos um lead').max(5000),
  responsavel: z.enum(RESPONSAVEIS).nullable(),
})

export const bulkStatusSchema = z.object({
  ids: z.array(z.string().min(1)).min(1, 'Selecione ao menos um lead').max(5000),
  status: z.enum(STATUS_CONTATO),
})

// Linha vinda da prévia de importação de planilha (.csv/.xlsx) — o usuário
// ainda pode editar antes de confirmar; só nome e WhatsApp são obrigatórios.
const importRowSchema = z.object({
  arenaName: z.string().min(1, 'Nome obrigatório').max(200),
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

export const importLeadsSchema = z.object({
  nichoId: z.string().min(1, 'Nicho obrigatório'),
  rows: z.array(importRowSchema).min(1, 'Nenhuma linha pra importar').max(5000),
})

export type ImportLeadsInput = z.infer<typeof importLeadsSchema>
