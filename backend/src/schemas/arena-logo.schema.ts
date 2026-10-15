import { z } from 'zod'

// Logo da arena (Configurações > Geral): imagem já redimensionada no navegador,
// enviada em base64. O formato é conferido pelos bytes no service, não pelo mimeType.
export const setArenaLogoSchema = z.object({
  data: z.string().min(1, 'Arquivo obrigatório').max(3_000_000, 'Imagem muito grande'),
})

export type SetArenaLogoInput = z.infer<typeof setArenaLogoSchema>
