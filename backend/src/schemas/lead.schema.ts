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

export const updateLeadStatusSchema = z.object({
  status: z.enum(STATUS_CONTATO),
})
