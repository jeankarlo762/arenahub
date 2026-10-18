import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { createHash, timingSafeEqual } from 'crypto'
import { env } from '../config/env'
import { crmProvisionBodySchema, provisionFromCrm, zodMessage } from '../services/crm-provision.service'

// Comparação em tempo constante: compara os SHA-256 (mesmo tamanho sempre),
// sem vazar o comprimento da chave.
function safeEqual(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest()
  const hb = createHash('sha256').update(b).digest()
  return timingSafeEqual(ha, hb)
}

async function requireCrmApiKey(request: FastifyRequest, reply: FastifyReply) {
  const expected = env.CRM_PROVISION_API_KEY
  if (!expected) {
    return reply.status(503).send({ error: true, message: 'Integração com o CRM não configurada', code: 'DISABLED' })
  }
  const header = request.headers['x-api-key']
  const provided = Array.isArray(header) ? header[0] : header
  if (!provided || !safeEqual(provided, expected)) {
    return reply.status(401).send({ error: true, message: 'Chave de API inválida', code: 'UNAUTHORIZED' })
  }
}

/**
 * Integração server-to-server (CRM MK -> ArenaHub). Plugin encapsulado do
 * Fastify: os hooks de JWT/tenant ficam em cada plugin de rota (authenticate
 * via addHook local), então aqui a única autenticação é a x-api-key.
 * NÃO remover na limpeza comercial (ver docs/PLANO_MIGRACAO_COMERCIAL_PARA_CRM.md).
 */
export async function crmIntegrationRoutes(app: FastifyInstance) {
  app.post(
    '/provision',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } }, preHandler: requireCrmApiKey },
    async (request, reply) => {
      const parsed = crmProvisionBodySchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({ error: true, message: zodMessage(parsed.error), code: 'BAD_REQUEST' })
      }
      try {
        const result = await provisionFromCrm(parsed.data)
        return reply.status(200).send(result)
      } catch (err) {
        const e = err as { statusCode?: number; code?: string; message?: string; tenantId?: string }
        // Falha DEPOIS de criar a arena (ex.: erro inesperado na transação): o CRM precisa receber o tenantId mesmo num 5xx,
        // senão a próxima tentativa tenta criar a arena de novo e bate em "Email da arena já cadastrado" para sempre.
        if (e.tenantId && !(e.statusCode && e.statusCode < 500)) {
          request.log.error({ err }, 'Falha ao configurar a arena do CRM')
          return reply.status(500).send({ error: true, message: 'Erro interno ao configurar a arena. Tente novamente.', code: 'PROVISION_FAILED', tenantId: e.tenantId })
        }
        if (e.statusCode && e.statusCode < 500) {
          return reply.status(e.statusCode).send({ error: true, message: e.message, code: e.code ?? 'ERROR', ...(e.tenantId ? { tenantId: e.tenantId } : {}) })
        }
        throw err
      }
    },
  )
}
