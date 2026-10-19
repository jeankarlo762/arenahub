import { FastifyReply, FastifyRequest } from 'fastify'
import { createHash, timingSafeEqual } from 'crypto'
import { env } from '../config/env'

// Comparação em tempo constante: compara os SHA-256 (mesmo tamanho sempre),
// sem vazar o comprimento da chave.
function safeEqual(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest()
  const hb = createHash('sha256').update(b).digest()
  return timingSafeEqual(ha, hb)
}

/**
 * Autenticação das rotas server-to-server do CRM MK (provisionamento e
 * administração das arenas): header x-api-key igual a CRM_PROVISION_API_KEY.
 * Sem a variável, a integração fica desligada (503).
 */
export async function requireCrmApiKey(request: FastifyRequest, reply: FastifyReply) {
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

export type CrmActor = { id: string | null; name: string; email: string | null }

/**
 * Quem, no CRM, disparou a ação. O CRM envia `x-crm-user` com um JSON em
 * base64 ({ id, name, email }). Serve só para registro (auditoria, autor da
 * master key) — a autorização é a chave de API, nunca este header.
 */
export function crmActor(request: FastifyRequest): CrmActor {
  const raw = request.headers['x-crm-user']
  const value = Array.isArray(raw) ? raw[0] : raw
  if (value) {
    try {
      const parsed = JSON.parse(Buffer.from(value, 'base64').toString('utf8')) as Partial<CrmActor>
      if (typeof parsed.name === 'string' && parsed.name.trim()) {
        return {
          id: typeof parsed.id === 'string' ? parsed.id.slice(0, 64) : null,
          name: parsed.name.slice(0, 120),
          email: typeof parsed.email === 'string' ? parsed.email.slice(0, 200) : null,
        }
      }
    } catch {
      // header malformado: cai no padrão abaixo
    }
  }
  return { id: null, name: 'Equipe Grupo MK (CRM)', email: null }
}
