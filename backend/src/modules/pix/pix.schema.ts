import { z } from 'zod'
import { PIX_KEY_TYPES } from './pix-key'

export const pixConfigSchema = z.object({
  keyType: z.enum(PIX_KEY_TYPES),
  key: z.string().trim().min(1, 'Informe a chave Pix').max(100),
  // Limites do próprio código Pix: o banco mostra no máximo 25 letras do nome e 15 da cidade.
  receiverName: z.string().trim().min(2, 'Informe o nome de quem recebe').max(25, 'Nome com no máximo 25 caracteres'),
  city: z.string().trim().min(2, 'Informe a cidade').max(15, 'Cidade com no máximo 15 caracteres'),
})

export type PixConfigInput = z.infer<typeof pixConfigSchema>
