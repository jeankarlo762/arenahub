import { z } from 'zod'
import { TRIGGER_KEYS, type WhatsAppTrigger } from '../services/whatsapp-messages.service'
import { isValidBrPhone } from '../shared/lib/phone'

export const whatsAppMessageSchema = z.object({
  name: z.string().trim().min(1, 'Dê um nome à mensagem').max(80),
  trigger: z.enum(TRIGGER_KEYS as [WhatsAppTrigger, ...WhatsAppTrigger[]], {
    errorMap: () => ({ message: 'Escolha o gatilho da mensagem' }),
  }),
  recipient: z.enum(['CLIENT', 'OWNER']),
  template: z.string().trim().min(1, 'Escreva o texto da mensagem').max(4000),
  active: z.boolean().default(true),
  // Lembrete: de 15 min a 7 dias antes do horário.
  offsetMinutes: z.number().int().min(15, 'Antecedência mínima de 15 min').max(10080, 'Antecedência máxima de 7 dias').nullable().optional(),
})

export const ownerNumberSchema = z.object({
  ownerNumber: z.string().max(25).refine((v) => v.trim() === '' || isValidBrPhone(v), 'Telefone incompleto — informe DDD + número'),
})

export const messageIdParamSchema = z.object({ id: z.string().min(1) })
