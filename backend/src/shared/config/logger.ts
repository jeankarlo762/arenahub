import pino from 'pino'
import { env } from './env'

/**
 * Logger único do back-end (JSON no Railway). A API usa o mesmo via Fastify; rotinas e serviços
 * importam este. Use `logger.error({ err, tenantId }, 'mensagem')`: o objeto vira campos pesquisáveis.
 */
export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : env.NODE_ENV === 'development' ? 'debug' : env.LOG_LEVEL,
})
