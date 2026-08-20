import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { authenticate, requireAdmin } from '../middlewares/auth'
import * as baileys from '../services/baileys.service'
import * as settings from '../services/settings.service'

const whatsAppConfigSchema = z.object({
  confirmation: z.string().max(2000).optional(),
  reminder: z.string().max(2000).optional(),
  owner: z.string().max(2000).optional(),
  ownerNumber: z.string().max(20).regex(/^[\d()\-\s]*$/, 'Número inválido').optional(),
})

export async function whatsappRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate)

  app.get('/status', { preHandler: requireAdmin }, async (_, reply) => {
    return reply.send(baileys.getInfo())
  })

  app.post('/connect', { preHandler: requireAdmin }, async (_, reply) => {
    await baileys.connect()
    return reply.send({ ok: true })
  })

  app.post('/disconnect', { preHandler: requireAdmin }, async (_, reply) => {
    await baileys.disconnect()
    return reply.send({ ok: true })
  })

  app.get('/config', async (_, reply) => {
    return reply.send(await settings.getWhatsAppConfig())
  })

  app.put('/config', { preHandler: requireAdmin }, async (request, reply) => {
    const body = whatsAppConfigSchema.parse(request.body)
    const clean = (v?: string) => (typeof v === 'string' ? v.trim() : undefined)
    return reply.send(
      await settings.setWhatsAppConfig({
        confirmation: clean(body.confirmation),
        reminder: clean(body.reminder),
        owner: clean(body.owner),
        ownerNumber: body.ownerNumber !== undefined ? body.ownerNumber.trim() : undefined,
      }),
    )
  })
}
