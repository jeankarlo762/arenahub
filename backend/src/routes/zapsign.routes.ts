import { FastifyInstance } from 'fastify'
import crypto from 'node:crypto'
import { handleWebhook } from '../services/contract.service'
import { getWebhookSecret } from '../services/zapsign.service'

// Rota PÚBLICA do webhook do ZapSign. O ZapSign chama esta URL quando um
// documento muda de estado (ex.: assinado) — aqui damos "baixa" automática
// no contrato. A segurança vem do segredo no path (`/webhook/:secret`),
// configurado como parte da URL no painel do ZapSign — sem o segredo
// correto, o evento é ignorado.
export async function zapsignRoutes(app: FastifyInstance) {
  app.post<{ Params: { secret: string } }>(
    '/webhook/:secret',
    { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } },
    async (request, reply) => {
      try {
        const expected = await getWebhookSecret()
        const provided = Buffer.from(request.params.secret ?? '')
        const known = Buffer.from(expected ?? '')
        const validSecret = !!expected && provided.length === known.length && crypto.timingSafeEqual(provided, known)
        if (!validSecret) {
          return reply.send({ ok: false })
        }

        const result = await handleWebhook(request.body)
        return reply.send({ ok: true, ...result })
      } catch (err) {
        console.error('[ZapSign] Erro no webhook:', err)
        // Sempre responde 200 para o ZapSign não ficar reenviando indefinidamente.
        return reply.send({ ok: false })
      }
    },
  )
}
