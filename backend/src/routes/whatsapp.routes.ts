import { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { authenticate, requireAdmin } from '../middlewares/auth'
import * as baileys from '../services/baileys.service'
import * as settings from '../services/settings.service'
import * as whatsappCloud from '../services/whatsapp-cloud.service'

const developerCredentialsSchema = z.object({
  wabaId: z.string().min(1, 'WABA ID obrigatório'),
  phoneNumberId: z.string().min(1, 'Phone Number ID obrigatório'),
  accessToken: z.string().min(1, 'Access Token obrigatório'),
})

const embeddedSignupCallbackSchema = z.object({
  code: z.string().min(1),
  wabaId: z.string().min(1),
  phoneNumberId: z.string().min(1),
})

const whatsAppConfigSchema = z.object({
  confirmation: z.string().max(2000).optional(),
  reminder: z.string().max(2000).optional(),
  owner: z.string().max(2000).optional(),
  ownerNumber: z.string().max(20).regex(/^[\d()\-\s]*$/, 'Número inválido').optional(),
})

export async function whatsappRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate)

  app.get('/status', { preHandler: requireAdmin }, async (request, reply) => {
    if (!request.user.tenantId) {
      return reply.status(400).send({ error: true, message: 'Esta ação exige um usuário vinculado a uma arena', code: 'TENANT_REQUIRED' })
    }
    return reply.send(baileys.getInfo(request.user.tenantId))
  })

  app.post('/connect', { preHandler: requireAdmin }, async (request, reply) => {
    if (!request.user.tenantId) {
      return reply.status(400).send({ error: true, message: 'Esta ação exige um usuário vinculado a uma arena', code: 'TENANT_REQUIRED' })
    }
    await baileys.connect(request.user.tenantId)
    return reply.send({ ok: true })
  })

  app.post('/disconnect', { preHandler: requireAdmin }, async (request, reply) => {
    if (!request.user.tenantId) {
      return reply.status(400).send({ error: true, message: 'Esta ação exige um usuário vinculado a uma arena', code: 'TENANT_REQUIRED' })
    }
    await baileys.disconnect(request.user.tenantId)
    return reply.send({ ok: true })
  })

  app.get('/config', async (_, reply) => {
    return reply.send(await settings.getWhatsAppConfig())
  })

  app.put('/config', { preHandler: requireAdmin }, async (request, reply) => {
    const body = whatsAppConfigSchema.parse(request.body)
    const clean = (v?: string) => (typeof v === 'string' ? settings.normalizeWhatsAppText(v) : undefined)
    return reply.send(
      await settings.setWhatsAppConfig({
        confirmation: clean(body.confirmation),
        reminder: clean(body.reminder),
        owner: clean(body.owner),
        ownerNumber: body.ownerNumber !== undefined ? body.ownerNumber.trim() : undefined,
      }),
    )
  })

  // ---------- API oficial (Meta Cloud API) — Developer + Coexistência ----------

  app.get('/cloud/status', { preHandler: requireAdmin }, async (request, reply) => {
    if (!request.user.tenantId) {
      return reply.status(400).send({ error: true, message: 'Esta ação exige um usuário vinculado a uma arena', code: 'TENANT_REQUIRED' })
    }
    return reply.send(await whatsappCloud.getTenantStatus(request.user.tenantId))
  })

  app.put('/cloud/developer', { preHandler: requireAdmin }, async (request, reply) => {
    if (!request.user.tenantId) {
      return reply.status(400).send({ error: true, message: 'Esta ação exige um usuário vinculado a uma arena', code: 'TENANT_REQUIRED' })
    }
    const body = developerCredentialsSchema.parse(request.body)
    return reply.send(await whatsappCloud.saveDeveloperCredentials(request.user.tenantId, body))
  })

  app.get('/cloud/embedded-signup/params', { preHandler: requireAdmin }, async (_request, reply) => {
    return reply.send(await whatsappCloud.getEmbeddedSignupParams())
  })

  app.post('/cloud/embedded-signup/callback', { preHandler: requireAdmin }, async (request, reply) => {
    if (!request.user.tenantId) {
      return reply.status(400).send({ error: true, message: 'Esta ação exige um usuário vinculado a uma arena', code: 'TENANT_REQUIRED' })
    }
    const body = embeddedSignupCallbackSchema.parse(request.body)
    return reply.send(await whatsappCloud.exchangeEmbeddedSignupCode(request.user.tenantId, body))
  })

  app.post('/cloud/disconnect', { preHandler: requireAdmin }, async (request, reply) => {
    if (!request.user.tenantId) {
      return reply.status(400).send({ error: true, message: 'Esta ação exige um usuário vinculado a uma arena', code: 'TENANT_REQUIRED' })
    }
    await whatsappCloud.disconnectCloud(request.user.tenantId)
    return reply.send({ ok: true })
  })
}
