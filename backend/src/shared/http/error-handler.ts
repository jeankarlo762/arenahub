import { FastifyError, FastifyReply, FastifyRequest } from 'fastify'
import { ZodError } from 'zod'
import { captureError } from '../config/observability'
import { getTenantId } from '../config/tenant-context'

export function errorHandler(
  error: FastifyError | Error,
  request: FastifyRequest,
  reply: FastifyReply,
): void {
  if (error instanceof ZodError) {
    // Mesmo formato de antes (`{ campo: ['mensagem'] }`), que o front usa para
    // marcar o campo com erro. Issues sem campo (do objeto todo) ficam fora.
    const fieldErrors: Record<string, string[]> = {}
    for (const issue of error.issues) {
      const field = issue.path[0]
      if (field === undefined) continue
      ;(fieldErrors[String(field)] ??= []).push(issue.message)
    }
    const [field, messages] = Object.entries(fieldErrors)[0] ?? []
    const message = field && messages?.[0] ? `${field}: ${messages[0]}` : 'Dados inválidos'
    reply.status(400).send({
      error: true,
      message,
      code: 'VALIDATION_ERROR',
      details: fieldErrors,
    })
    return
  }

  const statusCode = 'statusCode' in error ? (error.statusCode ?? 500) : 500

  if (statusCode === 400) {
    reply.status(400).send({ error: true, message: error.message, code: 'BAD_REQUEST' })
    return
  }

  if (statusCode === 401) {
    reply.status(401).send({ error: true, message: error.message, code: 'UNAUTHORIZED' })
    return
  }

  if (statusCode === 403) {
    reply.status(403).send({ error: true, message: error.message, code: 'FORBIDDEN' })
    return
  }

  if (statusCode === 404) {
    reply.status(404).send({ error: true, message: error.message, code: 'NOT_FOUND' })
    return
  }

  if (statusCode === 409) {
    reply.status(409).send({ error: true, message: error.message, code: 'CONFLICT' })
    return
  }

  if (statusCode === 429) {
    reply.status(429).send({ error: true, message: 'Muitas tentativas. Aguarde um minuto e tente de novo.', code: 'RATE_LIMITED' })
    return
  }

  // Demais erros 4xx (corpo grande demais, tipo de conteúdo não suportado...) mantêm o status:
  // antes viravam 500 e apareciam como falha do servidor.
  if (statusCode >= 400 && statusCode < 500) {
    reply.status(statusCode).send({ error: true, message: error.message, code: 'CLIENT_ERROR' })
    return
  }

  const tenantId = getTenantId() ?? null
  request.log.error({ err: error, tenantId, route: request.routeOptions.url }, 'erro inesperado')
  captureError(error, { tenantId, route: request.routeOptions.url, requestId: request.id })
  reply.status(500).send({ error: true, message: 'Erro interno do servidor', code: 'INTERNAL_ERROR' })
}
