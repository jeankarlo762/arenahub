import { FastifyInstance } from 'fastify'
import { authenticate, requireAdmin } from '../../shared/http/auth'
import { pixConfigSchema } from './pix.schema'
import * as pixService from './pix.service'

// Configurações → Financeiro: chave Pix em que a arena recebe as reservas do link público.
export async function pixRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate)
  const admin = { preHandler: requireAdmin }

  app.get('/', admin, async (_request, reply) => {
    return reply.send({ config: await pixService.getPixConfig() })
  })

  app.put('/', admin, async (request, reply) => {
    const input = pixConfigSchema.parse(request.body)
    return reply.send({ config: await pixService.savePixConfig(input) })
  })

  app.delete('/', admin, async (_request, reply) => {
    await pixService.deletePixConfig()
    return reply.status(204).send()
  })
}
