import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { authenticate, requireSuperAdmin } from '../middlewares/auth'
import * as prospectService from '../services/prospect.service'
import {
  createProspectSchema, updateProspectSchema, updateProspectStatusSchema, listProspectsQuerySchema,
} from '../schemas/prospect.schema'

export async function prospectRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate)
  app.addHook('preHandler', requireSuperAdmin)

  app.get('/', async (req: FastifyRequest, reply: FastifyReply) => {
    const filters = listProspectsQuerySchema.parse(req.query)
    return reply.send(await prospectService.listProspects(filters))
  })

  app.post('/', async (req: FastifyRequest, reply: FastifyReply) => {
    const input = createProspectSchema.parse(req.body)
    return reply.status(201).send(await prospectService.createProspect(input))
  })

  app.patch<{ Params: { id: string } }>('/:id', async (req, reply: FastifyReply) => {
    const input = updateProspectSchema.parse(req.body)
    return reply.send(await prospectService.updateProspect(req.params.id, input))
  })

  app.patch<{ Params: { id: string } }>('/:id/status', async (req, reply: FastifyReply) => {
    const { status } = updateProspectStatusSchema.parse(req.body)
    return reply.send(await prospectService.updateProspectStatus(req.params.id, status))
  })

  app.delete<{ Params: { id: string } }>('/:id', async (req, reply: FastifyReply) => {
    await prospectService.deleteProspect(req.params.id)
    return reply.status(204).send()
  })
}
