import { FastifyInstance } from 'fastify'
import { handleWebhook } from '../services/contract.service'

// Rota PÚBLICA do webhook do ZapSign. O ZapSign chama esta URL quando um
// documento muda de estado (ex.: assinado) — aqui damos "baixa" automática
// no contrato. A segurança vem de casar o token do documento com o contrato.
export async function zapsignRoutes(app: FastifyInstance) {
  app.post('/webhook', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (request, reply) => {
    try {
      const result = await handleWebhook(request.body)
      return reply.send({ ok: true, ...result })
    } catch (err) {
      console.error('[ZapSign] Erro no webhook:', err)
      // Sempre responde 200 para o ZapSign não ficar reenviando indefinidamente.
      return reply.send({ ok: false })
    }
  })
}
