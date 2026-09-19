import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { authenticate, requireSuperAdmin } from '../middlewares/auth'
import * as leadService from '../services/lead.service'
import {
  createNichoSchema, buscarLeadsSchema, listLeadsQuerySchema, updateLeadStatusSchema,
} from '../schemas/lead.schema'

export async function nichoRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate)
  app.addHook('preHandler', requireSuperAdmin)

  app.get('/', async (_req: FastifyRequest, reply: FastifyReply) => {
    return reply.send(await leadService.listNichos())
  })

  app.post('/', async (req: FastifyRequest, reply: FastifyReply) => {
    const { nome } = createNichoSchema.parse(req.body)
    return reply.status(201).send(await leadService.createNicho(nome))
  })

  app.delete<{ Params: { id: string } }>('/:id', async (req, reply: FastifyReply) => {
    await leadService.deleteNicho(req.params.id)
    return reply.status(204).send()
  })
}

export async function leadRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate)
  app.addHook('preHandler', requireSuperAdmin)

  app.get('/', async (req: FastifyRequest, reply: FastifyReply) => {
    const filters = listLeadsQuerySchema.parse(req.query)
    return reply.send(await leadService.listLeads(filters))
  })

  app.post('/buscar', async (req: FastifyRequest, reply: FastifyReply) => {
    const { nichoId, cidades } = buscarLeadsSchema.parse(req.body)
    return reply.send(await leadService.buscarLeads(nichoId, cidades))
  })

  app.patch<{ Params: { id: string } }>('/:id', async (req, reply: FastifyReply) => {
    const { status } = updateLeadStatusSchema.parse(req.body)
    return reply.send(await leadService.updateLeadStatus(req.params.id, status))
  })
}
