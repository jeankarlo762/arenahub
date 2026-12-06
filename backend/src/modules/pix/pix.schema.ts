import { z } from 'zod'
import { PIX_KEY_TYPES } from './pix-key'

export const pixConfigSchema = z.object({
  keyType: z.enum(PIX_KEY_TYPES),
  key: z.string().trim().min(1, 'Informe a chave Pix').max(100),
  // Limites do próprio código Pix: o banco mostra no máximo 25 letras do nome e 15 da cidade.
  receiverName: z.string().trim().min(2, 'Informe o nome de quem recebe').max(25, 'Nome com no máximo 25 caracteres'),
  city: z.string().trim().min(2, 'Informe a cidade').max(15, 'Cidade com no máximo 15 caracteres'),
  // Sinal cobrado na reserva pelo link público: 1 a 100% do valor.
  depositPercent: z.coerce.number().int('Use um número inteiro').min(1, 'Mínimo 1%').max(100, 'Máximo 100%').default(100),
  allowPayAtVenue: z.boolean().default(false),
})

export type PixConfigInput = z.infer<typeof pixConfigSchema>
