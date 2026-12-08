import { z } from 'zod'
import { PIX_KEY_TYPES } from './pix-key'

// Sinal cobrado na reserva pelo link público: 1 a 100% do valor.
const depositPercent = z.coerce.number().int('Use um número inteiro').min(1, 'Mínimo 1%').max(100, 'Máximo 100%').default(100)

/** Manual: Pix estático na chave do dono; o cliente informa que pagou e o dono confere no extrato. */
const staticSchema = z.object({
  mode: z.literal('STATIC'),
  keyType: z.enum(PIX_KEY_TYPES),
  key: z.string().trim().min(1, 'Informe a chave Pix').max(100),
  // Limites do próprio código Pix: o banco mostra no máximo 25 letras do nome e 15 da cidade.
  receiverName: z.string().trim().min(2, 'Informe o nome de quem recebe').max(25, 'Nome com no máximo 25 caracteres'),
  city: z.string().trim().min(2, 'Informe a cidade').max(15, 'Cidade com no máximo 15 caracteres'),
  depositPercent,
})

/** Automático: cobrança na conta Asaas do dono; a reserva só é confirmada quando o Pix cai. */
const asaasSchema = z.object({
  mode: z.literal('ASAAS'),
  // Opcional quando a conta já está conectada (salvar só a porcentagem não pede a chave de novo).
  apiKey: z.string().trim().min(20, 'API key do Asaas inválida').max(300).optional(),
  sandbox: z.boolean().default(false),
  depositPercent,
})

// Telas antigas mandam sem `mode`: tratadas como o Pix manual.
export const pixConfigSchema = z.preprocess(
  (body) => (body && typeof body === 'object' && !('mode' in body) ? { ...body, mode: 'STATIC' } : body),
  z.discriminatedUnion('mode', [staticSchema, asaasSchema]),
)

export type PixConfigInput = z.infer<typeof pixConfigSchema>
