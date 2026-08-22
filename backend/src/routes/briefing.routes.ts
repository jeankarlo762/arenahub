import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { authenticate, requireSuperAdmin } from '../middlewares/auth'
import { env } from '../config/env'
import * as briefingService from '../services/briefing.service'
import {
  createTemplateSchema,
  setTemplateActiveSchema,
  createFieldSchema,
  updateFieldSchema,
  reorderFieldsSchema,
} from '../schemas/briefing.schema'

// Rotas do super admin pro form builder de Briefing (templates + campos).
// Envio de resposta pelo próprio lead vive em public.routes.ts (sem auth).
export async function briefingRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate)
  app.addHook('preHandler', requireSuperAdmin)

  // ---------- Templates ----------
  app.get('/templates', async (_req, reply: FastifyReply) => {
    return reply.send(await briefingService.listTemplates())
  })

  app.get<{ Params: { id: string } }>('/templates/:id', async (req, reply: FastifyReply) => {
    return reply.send(await briefingService.getTemplate(req.params.id))
  })

  app.post('/templates', async (req: FastifyRequest, reply: FastifyReply) => {
    const { type, name } = createTemplateSchema.parse(req.body)
    const template = await briefingService.createTemplate(type, name)
    return reply.status(201).send(template)
  })

  app.patch<{ Params: { id: string } }>('/templates/:id/active', async (req, reply: FastifyReply) => {
    const { active } = setTemplateActiveSchema.parse(req.body)
    return reply.send(await briefingService.setTemplateActive(req.params.id, active))
  })

  app.delete<{ Params: { id: string } }>('/templates/:id', async (req, reply: FastifyReply) => {
    await briefingService.deleteTemplate(req.params.id)
    return reply.status(204).send()
  })

  // ---------- Campos ----------
  app.post<{ Params: { id: string } }>('/templates/:id/fields', async (req, reply: FastifyReply) => {
    const input = createFieldSchema.parse(req.body)
    const field = await briefingService.addField(req.params.id, input)
    return reply.status(201).send(field)
  })

  app.patch<{ Params: { id: string } }>('/fields/:id', async (req, reply: FastifyReply) => {
    const input = updateFieldSchema.parse(req.body)
    return reply.send(await briefingService.updateField(req.params.id, input))
  })

  app.delete<{ Params: { id: string } }>('/fields/:id', async (req, reply: FastifyReply) => {
    await briefingService.deleteField(req.params.id)
    return reply.status(204).send()
  })

  app.post<{ Params: { id: string } }>('/templates/:id/fields/reorder', async (req, reply: FastifyReply) => {
    const { fieldIds } = reorderFieldsSchema.parse(req.body)
    return reply.send(await briefingService.reorderFields(req.params.id, fieldIds))
  })

  // ---------- Respostas do lead / link público ----------
  app.get<{ Params: { leadId: string } }>('/leads/:leadId/responses', async (req, reply: FastifyReply) => {
    return reply.send(await briefingService.getResponses(req.params.leadId))
  })

  app.post<{ Params: { leadId: string } }>('/leads/:leadId/briefing-link', async (req, reply: FastifyReply) => {
    const token = await briefingService.generateBriefingToken(req.params.leadId)
    const url = `${env.FRONTEND_URL.replace(/\/$/, '')}/briefing/${token}`
    return reply.send({ token, url })
  })
}
