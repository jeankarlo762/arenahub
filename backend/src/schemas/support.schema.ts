import { z } from 'zod'

export const sendTicketMessageSchema = z.object({
  body: z.string().min(1, 'Mensagem obrigatória').max(5000),
  attachmentBase64: z.string().optional().nullable(),
  attachmentName: z.string().optional().nullable(),
})

export type SendTicketMessageInput = z.infer<typeof sendTicketMessageSchema>
