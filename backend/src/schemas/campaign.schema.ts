import { z } from 'zod'
import { STATUS_CONTATO } from './lead.schema'

export const createCampaignSchema = z.object({
  name: z.string().min(1, 'Nome obrigatório').max(120),
  // Variações da mensagem (ex.: "Oi", "Opa", "Olá") — cada destinatário
  // recebe uma escolhida ao acaso.
  messages: z.array(z.string().min(1, 'Mensagem vazia').max(1000)).min(1, 'Informe ao menos uma mensagem').max(20),
  targetStatus: z.enum(STATUS_CONTATO),
  // Opcional: restringe os destinatários a um nicho; sem valor = todos os nichos.
  nichoId: z.string().min(1).nullish(),
  // Opcional: restringe os destinatários a uma cidade; sem valor = todas as cidades.
  cidade: z.string().trim().min(1).nullish(),
  delayMinSec: z.number().int().min(1, 'Mínimo de 1 segundo').max(3600).default(5),
  delayMaxSec: z.number().int().min(1, 'Mínimo de 1 segundo').max(3600).default(15),
}).refine((d) => d.delayMaxSec >= d.delayMinSec, {
  message: 'O delay máximo deve ser maior ou igual ao mínimo',
  path: ['delayMaxSec'],
})

export type CreateCampaignInput = z.infer<typeof createCampaignSchema>
