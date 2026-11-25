import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { z } from 'zod'
import { prisma } from '../shared/config/database'
import { requireCrmApiKey, crmActor } from '../shared/http/crm-api-key'
import { hashPassword } from '../shared/security/password'
import * as emailService from '../services/email.service'
import * as whatsappCloudService from '../services/whatsapp-cloud.service'
import * as tenantService from '../services/tenant.service'
import { queryAuditLogs, type AuditQueryFilters } from '../services/audit.service'
import { env } from '../shared/config/env'
import { setUser } from '../shared/config/tenant-context'

/**
 * Administração das arenas pelo módulo "ArenaHub" do CRM MK (antigo painel
 * Super Admin). Server-to-server: autenticada só pela x-api-key do CRM, sem
 * JWT e sem contexto de tenant — as consultas daqui enxergam todas as arenas,
 * como o super admin enxergava. Os formatos de resposta são os mesmos do
 * antigo /api/superadmin, para o CRM só repassar.
 */

// adminName/adminEmail/adminPassword são opcionais — toda arena já ganha um
// login de suporte padrão da MK automaticamente (ver tenant.service.ts). Se
// algum dos três vier preenchido, os outros dois passam a ser obrigatórios
// (não dá pra criar um admin "pela metade").
const createTenantSchema = z.object({
  name: z.string().min(1, 'Nome obrigatório'),
  email: z.string().email('Email inválido').transform((v) => v.toLowerCase().trim()),
  phone: z.string().optional(),
  mrrValue: z.coerce.number().min(0).default(0),
  setupFee: z.coerce.number().min(0).default(0),
  modulesConfig: z.string().optional().nullable(),
  adminName: z.string().min(1, 'Nome do admin obrigatório').optional(),
  adminEmail: z.string().email('Email do admin inválido').transform((v) => v.toLowerCase().trim()).optional(),
  adminPassword: z.string().min(6, 'Senha mínima 6 caracteres').optional(),
  // Login temporário: se enviado, a arena é desativada automaticamente após esta data.
  expiresAt: z.string().datetime().optional().nullable(),
}).refine((d) => {
  const filled = [d.adminName, d.adminEmail, d.adminPassword].filter((v) => v !== undefined && v !== '')
  return filled.length === 0 || filled.length === 3
}, { message: 'Preencha nome, e-mail e senha do admin, ou deixe os três em branco', path: ['adminEmail'] })

const createTenantUserSchema = z.object({
  name: z.string().min(1, 'Nome obrigatório'),
  email: z.string().email('Email inválido').transform((v) => v.toLowerCase().trim()),
  password: z.string().min(6, 'Senha mínima 6 caracteres'),
  role: z.enum(['ADMIN', 'OPERATOR'], { errorMap: () => ({ message: 'Cargo inválido. Use ADMIN ou OPERATOR' }) }).default('OPERATOR'),
})

// Paginação opcional: sem page/pageSize, devolve o array completo (formato que
// as telas consomem hoje).
const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
})

const notFound = (reply: FastifyReply, message: string) =>
  reply.status(404).send({ error: true, message, code: 'NOT_FOUND' })

export async function crmAdminRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireCrmApiKey)
  // Autor das alterações na auditoria do ArenaHub = quem agiu no CRM (sem isso, os registros sairiam como "Sistema").
  app.addHook('preHandler', async (request) => {
    const actor = crmActor(request)
    setUser({ id: actor.id ?? 'crm', name: `${actor.name} (CRM)`, email: actor.email ?? '', role: 'CRM' })
  })

  // ---------- Tenants ----------
  app.get('/tenants', async (req: FastifyRequest<{ Querystring: { page?: string; pageSize?: string } }>, reply: FastifyReply) => {
    const { page, pageSize } = paginationQuerySchema.parse(req.query)
    const query = { orderBy: { createdAt: 'desc' as const }, include: { _count: { select: { users: true } } } }

    if (page === undefined && pageSize === undefined) {
      return reply.send(await prisma.tenant.findMany(query))
    }

    const finalPage = page ?? 1
    const finalPageSize = pageSize ?? 20
    const [total, tenants] = await prisma.$transaction([
      prisma.tenant.count(),
      prisma.tenant.findMany({ ...query, skip: (finalPage - 1) * finalPageSize, take: finalPageSize }),
    ])
    return reply.send({ items: tenants, total, page: finalPage, pageSize: finalPageSize })
  })

  app.post('/tenants', async (req: FastifyRequest, reply: FastifyReply) => {
    const input = createTenantSchema.parse(req.body)
    const { tenant, reactivated } = await tenantService.createOrReactivateTenant({
      ...input,
      expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
    })
    return reply.status(reactivated ? 200 : 201).send({ ...tenant, reactivated })
  })

  app.patch<{ Params: { id: string } }>('/tenants/:id', async (req, reply: FastifyReply) => {
    const input = z.object({
      active: z.boolean().optional(),
      name: z.string().min(1).optional(),
      phone: z.string().optional(),
      mrrValue: z.coerce.number().min(0).optional(),
      setupFee: z.coerce.number().min(0).optional(),
      modulesConfig: z.string().nullable().optional(),
      // Login temporário: enviar null remove a expiração (torna a arena permanente).
      expiresAt: z.string().datetime().nullable().optional(),
    }).parse(req.body)

    const existing = await prisma.tenant.findUnique({ where: { id: req.params.id } })
    if (!existing) return notFound(reply, 'Arena não encontrada')

    const { expiresAt, ...rest } = input
    let trialExpiresAt = expiresAt !== undefined ? (expiresAt ? new Date(expiresAt) : null) : existing.trialExpiresAt
    // Reativar uma arena cujo acesso temporário já expirou, sem enviar um
    // novo `expiresAt` no mesmo request, torna a arena permanente — senão o
    // agendador de expiração (a cada 5 min) desativaria de novo em seguida.
    if (rest.active === true && trialExpiresAt && trialExpiresAt.getTime() <= Date.now()) {
      trialExpiresAt = null
    }
    const tenant = await prisma.tenant.update({
      where: { id: req.params.id },
      data: { ...rest, trialExpiresAt },
    })
    return reply.send(tenant)
  })

  app.post<{ Params: { id: string } }>('/tenants/:id/booking-slug', async (req, reply: FastifyReply) => {
    const { slug } = z.object({ slug: z.string().optional() }).parse(req.body)
    const finalSlug = (slug ?? '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-') || null
    try {
      const tenant = await prisma.tenant.update({
        where: { id: req.params.id },
        data: { bookingSlug: finalSlug },
      })
      return reply.send(tenant)
    } catch (err) {
      const e = err as { code?: string }
      if (e.code === 'P2002') {
        return reply.status(409).send({ error: true, message: 'Slug já está em uso por outra arena', code: 'CONFLICT' })
      }
      if (e.code === 'P2025') return notFound(reply, 'Arena não encontrada')
      throw err
    }
  })

  app.delete<{ Params: { id: string } }>('/tenants/:id', async (req, reply: FastifyReply) => {
    await tenantService.deleteTenantCompletely(req.params.id)
    return reply.status(204).send()
  })

  // Resumo (quadras, agendamentos, bar) e quadras da arena — detalhe da arena no CRM.
  app.get<{ Params: { id: string } }>('/tenants/:id/dashboard-summary', async (req, reply: FastifyReply) => {
    return reply.send(await tenantService.getTenantDashboardSummary(req.params.id))
  })

  app.get<{ Params: { id: string } }>('/tenants/:id/courts', async (req, reply: FastifyReply) => {
    return reply.send(await tenantService.listTenantCourts(req.params.id))
  })

  // Quadra inativa pode ser excluída (soft delete) mesmo que seja a última.
  app.delete<{ Params: { id: string; courtId: string } }>('/tenants/:id/courts/:courtId', async (req, reply: FastifyReply) => {
    return reply.send(await tenantService.deleteTenantCourt(req.params.id, req.params.courtId))
  })

  // ---------- Usuários das arenas ----------
  const userSelect = {
    id: true, name: true, email: true, role: true, active: true, createdAt: true,
    tenant: { select: { id: true, name: true, active: true, trialExpiresAt: true } },
  } as const
  const mapUser = (u: {
    id: string; name: string; email: string; role: string; active: boolean; createdAt: Date
    tenant: { id: string; name: string; active: boolean; trialExpiresAt: Date | null } | null
  }) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    active: u.active,
    createdAt: u.createdAt,
    tenantId: u.tenant?.id ?? null,
    tenantName: u.tenant?.name ?? '—',
    tenantActive: u.tenant?.active ?? null,
    tenantTrialExpiresAt: u.tenant?.trialExpiresAt ?? null,
  })

  // Só usuários de arena: contas antigas sem arena (o super admin legado) não aparecem nem podem ser alteradas daqui.
  const tenantUserWhere = { tenantId: { not: null } }

  app.get('/users', async (req: FastifyRequest<{ Querystring: { page?: string; pageSize?: string } }>, reply: FastifyReply) => {
    const { page, pageSize } = paginationQuerySchema.parse(req.query)
    const query = { where: tenantUserWhere, select: userSelect, orderBy: { createdAt: 'desc' as const } }

    if (page === undefined && pageSize === undefined) {
      return reply.send((await prisma.user.findMany(query)).map(mapUser))
    }

    const finalPage = page ?? 1
    const finalPageSize = pageSize ?? 20
    const [total, users] = await prisma.$transaction([
      prisma.user.count({ where: tenantUserWhere }),
      prisma.user.findMany({ ...query, skip: (finalPage - 1) * finalPageSize, take: finalPageSize }),
    ])
    return reply.send({ items: users.map(mapUser), total, page: finalPage, pageSize: finalPageSize })
  })

  app.get<{ Params: { id: string }; Querystring: { page?: string; pageSize?: string } }>('/tenants/:id/users', async (req, reply: FastifyReply) => {
    const { page, pageSize } = paginationQuerySchema.parse(req.query)
    const where = { tenantId: req.params.id }
    const query = {
      where,
      select: { id: true, name: true, email: true, role: true, active: true, createdAt: true },
      orderBy: { createdAt: 'desc' as const },
    }

    if (page === undefined && pageSize === undefined) {
      return reply.send(await prisma.user.findMany(query))
    }

    const finalPage = page ?? 1
    const finalPageSize = pageSize ?? 20
    const [total, users] = await prisma.$transaction([
      prisma.user.count({ where }),
      prisma.user.findMany({ ...query, skip: (finalPage - 1) * finalPageSize, take: finalPageSize }),
    ])
    return reply.send({ items: users, total, page: finalPage, pageSize: finalPageSize })
  })

  app.post<{ Params: { id: string } }>('/tenants/:id/users', async (req, reply: FastifyReply) => {
    const input = createTenantUserSchema.parse(req.body)

    const tenant = await prisma.tenant.findUnique({ where: { id: req.params.id } })
    if (!tenant) return notFound(reply, 'Arena não encontrada')

    const existing = await prisma.user.findUnique({ where: { email: input.email } })
    if (existing) {
      return reply.status(409).send({ error: true, message: 'Email já está em uso', code: 'CONFLICT' })
    }

    const user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash: await hashPassword(input.password),
        role: input.role,
        tenantId: tenant.id,
      },
      select: { id: true, name: true, email: true, role: true, active: true, createdAt: true },
    })
    return reply.status(201).send(user)
  })

  app.patch<{ Params: { id: string } }>('/users/:id', async (req, reply: FastifyReply) => {
    const input = z.object({
      name: z.string().min(1, 'Nome não pode ser vazio').optional(),
      role: z.enum(['ADMIN', 'OPERATOR'], { errorMap: () => ({ message: 'Cargo inválido. Use ADMIN ou OPERATOR' }) }).optional(),
      active: z.boolean().optional(),
      password: z.string().min(6, 'Senha deve ter no mínimo 6 caracteres').optional(),
    }).parse(req.body)

    const target = await prisma.user.findUnique({ where: { id: req.params.id }, select: { id: true, tenantId: true, role: true, active: true } })
    if (!target?.tenantId) return notFound(reply, 'Usuário não encontrado')

    // Rebaixar ou desativar o único ADMIN ativo deixaria a arena sem ninguém que consiga administrá-la.
    const losesAdmin = target.role === 'ADMIN' && target.active && (input.role === 'OPERATOR' || input.active === false)
    if (losesAdmin) {
      const otherAdmins = await prisma.user.count({
        where: { tenantId: target.tenantId, role: 'ADMIN', active: true, id: { not: target.id } },
      })
      if (otherAdmins === 0) {
        return reply.status(409).send({
          error: true,
          message: 'Este é o único administrador ativo da arena. Promova ou ative outro admin antes de rebaixar ou desativar este usuário.',
          code: 'CONFLICT',
        })
      }
    }

    const data: Record<string, unknown> = {}
    if (input.name !== undefined) data.name = input.name
    if (input.role !== undefined) data.role = input.role
    if (input.active !== undefined) data.active = input.active
    if (input.password) data.passwordHash = await hashPassword(input.password)

    const user = await prisma.user.update({
      where: { id: req.params.id },
      data,
      select: { id: true, name: true, email: true, role: true, active: true },
    })
    return reply.send(user)
  })

  // Exclusão bloqueada para o último ADMIN da arena — a arena nunca fica sem ninguém que consiga entrar.
  app.delete<{ Params: { id: string } }>('/users/:id', async (req, reply: FastifyReply) => {
    const target = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: { id: true, role: true, tenantId: true },
    })
    if (!target?.tenantId) return notFound(reply, 'Usuário não encontrado')

    if (target.role === 'ADMIN') {
      const otherAdmins = await prisma.user.count({
        where: { tenantId: target.tenantId, role: 'ADMIN', id: { not: target.id } },
      })
      if (otherAdmins === 0) {
        return reply.status(409).send({
          error: true,
          message: 'Este é o único administrador da arena. Crie outro admin antes de excluir este usuário.',
          code: 'CONFLICT',
        })
      }
    }

    await prisma.user.delete({ where: { id: target.id } })
    return reply.status(204).send()
  })

  // ---------- Master Key ----------
  // Senha mestra que permite à equipe MK entrar em qualquer conta de arena (POST /api/auth/masterkey).
  app.get('/master-key', async (_req: FastifyRequest, reply: FastifyReply) => {
    const mk = await prisma.masterKey.findFirst({ orderBy: { createdAt: 'desc' } })
    return reply.send({ configured: !!mk, updatedAt: mk?.updatedAt ?? null })
  })

  app.put('/master-key', async (req: FastifyRequest, reply: FastifyReply) => {
    const { key } = z.object({ key: z.string().min(8, 'A senha mestra deve ter no mínimo 8 caracteres') }).parse(req.body)
    const keyHash = await hashPassword(key)
    const actor = crmActor(req)
    await prisma.$transaction([
      prisma.masterKey.deleteMany({}),
      prisma.masterKey.create({ data: { keyHash, createdBy: `crm:${actor.email ?? actor.name}` } }),
    ])
    return reply.send({ configured: true })
  })

  app.delete('/master-key', async (_req: FastifyRequest, reply: FastifyReply) => {
    await prisma.masterKey.deleteMany({})
    return reply.status(204).send()
  })

  // ---------- Auditoria global (todas as arenas) ----------
  app.get('/audit', async (req: FastifyRequest<{ Querystring: AuditQueryFilters }>, reply: FastifyReply) => {
    const { logs, total, page, pageSize, totalPages } = await queryAuditLogs(req.query)

    const tenantIds = [...new Set(logs.map((l) => l.tenantId).filter((x): x is string => !!x))]
    const tenantsList = tenantIds.length
      ? await prisma.tenant.findMany({ where: { id: { in: tenantIds } }, select: { id: true, name: true } })
      : []
    const nameMap = new Map(tenantsList.map((t) => [t.id, t.name]))

    return reply.send({
      logs: logs.map((l) => ({ ...l, tenantName: l.tenantId ? (nameMap.get(l.tenantId) ?? '—') : '—' })),
      total,
      page,
      pageSize,
      totalPages,
    })
  })

  // ---------- Alertas de falha de envio (WhatsApp/e-mail) de todas as arenas ----------
  app.get('/alerts', async (_req: FastifyRequest, reply: FastifyReply) => {
    const alerts = await prisma.systemAlert.findMany({
      where: { resolved: false },
      orderBy: { createdAt: 'desc' },
      take: 50,
    })
    return reply.send(alerts)
  })

  app.patch<{ Params: { id: string } }>('/alerts/:id/resolve', async (req, reply: FastifyReply) => {
    const alert = await prisma.systemAlert.findUnique({ where: { id: req.params.id } })
    if (!alert) return notFound(reply, 'Alerta não encontrado')
    return reply.send(await prisma.systemAlert.update({ where: { id: alert.id }, data: { resolved: true } }))
  })

  // ---------- E-mail global (Gmail OAuth2) ----------
  // Segredos nunca são devolvidos.
  app.get('/email', async (_req: FastifyRequest, reply: FastifyReply) => {
    return reply.send(await emailService.getEmailConfig())
  })

  app.put('/email', async (req: FastifyRequest, reply: FastifyReply) => {
    const input = z.object({
      senderEmail: z.string().email('E-mail inválido').or(z.literal('')).optional(),
      senderName: z.string().max(120).optional(),
      clientId: z.string().max(400).optional(),
      clientSecret: z.string().max(400).optional(),
      active: z.boolean().optional(),
      clientSubject: z.string().max(300).optional(),
      clientBodyHtml: z.string().max(20000).optional(),
      ownerSubject: z.string().max(300).optional(),
      ownerBodyHtml: z.string().max(20000).optional(),
    }).parse(req.body)
    return reply.send(await emailService.setEmailConfig(input))
  })

  // URL de consentimento do Google. O redirect_uri é o callback público deste
  // backend, que depois devolve o navegador para a tela de integrações do CRM.
  // Exige BACKEND_URL: o Host desta requisição é o do CRM chamando, não o público.
  app.post('/email/auth-url', async (_req: FastifyRequest, reply: FastifyReply) => {
    if (!env.BACKEND_URL) {
      return reply.status(409).send({ error: true, message: 'Defina BACKEND_URL no ArenaHub (endereço público do backend) para conectar o Gmail.', code: 'CONFIG' })
    }
    const redirectUri = `${env.BACKEND_URL.replace(/\/$/, '')}/api/email/oauth/callback`
    return reply.send(await emailService.getGoogleAuthUrl(redirectUri))
  })

  app.post('/email/disconnect', async (_req: FastifyRequest, reply: FastifyReply) => {
    await emailService.disconnectEmail()
    return reply.send({ ok: true })
  })

  app.post('/email/test', async (req: FastifyRequest, reply: FastifyReply) => {
    const { to } = z.object({ to: z.string().email('E-mail inválido') }).parse(req.body)
    await emailService.sendTestEmail(to)
    return reply.send({ ok: true })
  })

  // ---------- WhatsApp oficial (número único da plataforma que notifica todas as arenas) ----------
  app.get('/integrations/whatsapp-cloud', async (_req: FastifyRequest, reply: FastifyReply) => {
    return reply.send(await whatsappCloudService.getGlobalConfig())
  })

  app.put('/integrations/whatsapp-cloud', async (req: FastifyRequest, reply: FastifyReply) => {
    const input = z.object({
      wabaId: z.string().max(60).optional(),
      phoneNumberId: z.string().max(60).optional(),
      accessToken: z.string().max(600).optional(),
      fallbackTemplateName: z.string().max(100).optional(),
      fallbackTemplateLang: z.string().max(10).optional(),
      webhookVerifyToken: z.string().max(200).optional(),
      active: z.boolean().optional(),
    }).parse(req.body)
    return reply.send(await whatsappCloudService.setGlobalConfig(input))
  })
}
