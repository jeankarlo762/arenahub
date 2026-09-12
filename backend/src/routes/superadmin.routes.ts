import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { z } from 'zod'
import { prisma } from '../config/database'
import { authenticate, requireSuperAdmin } from '../middlewares/auth'
import { hashPassword } from '../utils/password'
import * as emailService from '../services/email.service'
import * as contractService from '../services/contract.service'
import * as zapsignService from '../services/zapsign.service'
import * as asaasService from '../services/asaas.service'
import * as whatsappCloudService from '../services/whatsapp-cloud.service'
import * as supportService from '../services/support.service'
import * as commercialSettingsService from '../services/commercial-settings.service'
import { sendTicketMessageSchema } from '../schemas/support.schema'
import { getUser } from '../config/tenant-context'
import * as tenantService from '../services/tenant.service'
import { queryAuditLogs, type AuditQueryFilters } from '../services/audit.service'
import { env } from '../config/env'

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
  // Login temporário: se enviado, a arena é excluída automaticamente após esta data.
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

// Paginação opcional: quando nenhum dos dois params é enviado, os endpoints que a
// usam mantêm o comportamento atual (array completo, sem paginar) — compatibilidade
// com o frontend, que ainda não consome o formato paginado.
const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
})

export async function superAdminRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate)
  app.addHook('preHandler', requireSuperAdmin)

  // ---------- Tenants ----------
  app.get('/tenants', async (req: FastifyRequest<{ Querystring: { page?: string; pageSize?: string } }>, reply: FastifyReply) => {
    const { page, pageSize } = paginationQuerySchema.parse(req.query)

    if (page === undefined && pageSize === undefined) {
      const tenants = await prisma.tenant.findMany({
        orderBy: { createdAt: 'desc' },
        include: { _count: { select: { users: true } } },
      })
      return reply.send(tenants)
    }

    const finalPage = page ?? 1
    const finalPageSize = pageSize ?? 20
    const [total, tenants] = await prisma.$transaction([
      prisma.tenant.count(),
      prisma.tenant.findMany({
        orderBy: { createdAt: 'desc' },
        include: { _count: { select: { users: true } } },
        skip: (finalPage - 1) * finalPageSize,
        take: finalPageSize,
      }),
    ])
    return reply.send({ items: tenants, total, page: finalPage, pageSize: finalPageSize })
  })

  app.post('/tenants', async (req: FastifyRequest, reply: FastifyReply) => {
    const input = createTenantSchema.parse(req.body)
    const { tenant, reactivated } = await tenantService.createOrReactivateTenant({
      ...input,
      expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
    })
    // Toda arena precisa ter um Cliente (PipelineLead) vinculado — quem nasce
    // do Pipe/briefing já traz um; esta é a única via que cria a arena direto,
    // então fecha a exceção aqui.
    await tenantService.ensureLeadForTenant(tenant)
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
    if (!existing) {
      return reply.status(404).send({ error: true, message: 'Arena não encontrada', code: 'NOT_FOUND' })
    }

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
      if (e.code === 'P2025') {
        return reply.status(404).send({ error: true, message: 'Arena não encontrada', code: 'NOT_FOUND' })
      }
      throw err
    }
  })

  app.delete<{ Params: { id: string } }>('/tenants/:id', async (req, reply: FastifyReply) => {
    await tenantService.deleteTenantCompletely(req.params.id)
    return reply.status(204).send()
  })

  // ---------- Users (across all tenants) ----------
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

  app.get('/users', async (req: FastifyRequest<{ Querystring: { page?: string; pageSize?: string } }>, reply: FastifyReply) => {
    const { page, pageSize } = paginationQuerySchema.parse(req.query)
    const where = { role: { not: 'SUPERADMIN' as const } }

    if (page === undefined && pageSize === undefined) {
      const users = await prisma.user.findMany({
        where,
        select: userSelect,
        orderBy: { createdAt: 'desc' },
      })
      return reply.send(users.map(mapUser))
    }

    const finalPage = page ?? 1
    const finalPageSize = pageSize ?? 20
    const [total, users] = await prisma.$transaction([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        select: userSelect,
        orderBy: { createdAt: 'desc' },
        skip: (finalPage - 1) * finalPageSize,
        take: finalPageSize,
      }),
    ])
    return reply.send({ items: users.map(mapUser), total, page: finalPage, pageSize: finalPageSize })
  })

  // Users of a specific tenant
  app.get<{ Params: { id: string }; Querystring: { page?: string; pageSize?: string } }>('/tenants/:id/users', async (req, reply: FastifyReply) => {
    const { page, pageSize } = paginationQuerySchema.parse(req.query)
    const where = { tenantId: req.params.id }
    const select = { id: true, name: true, email: true, role: true, active: true, createdAt: true } as const

    if (page === undefined && pageSize === undefined) {
      const users = await prisma.user.findMany({
        where,
        select,
        orderBy: { createdAt: 'desc' },
      })
      return reply.send(users)
    }

    const finalPage = page ?? 1
    const finalPageSize = pageSize ?? 20
    const [total, users] = await prisma.$transaction([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        select,
        orderBy: { createdAt: 'desc' },
        skip: (finalPage - 1) * finalPageSize,
        take: finalPageSize,
      }),
    ])
    return reply.send({ items: users, total, page: finalPage, pageSize: finalPageSize })
  })

  // Cards informativos do drawer de Cliente (quadras, agendamentos, bar)
  app.get<{ Params: { id: string } }>('/tenants/:id/dashboard-summary', async (req, reply: FastifyReply) => {
    return reply.send(await tenantService.getTenantDashboardSummary(req.params.id))
  })

  // Lista/exclusão de quadras do tenant a partir do drawer de Cliente — quadra
  // inativa pode ser excluída (soft delete) mesmo que seja a última.
  app.get<{ Params: { id: string } }>('/tenants/:id/courts', async (req, reply: FastifyReply) => {
    return reply.send(await tenantService.listTenantCourts(req.params.id))
  })

  app.delete<{ Params: { id: string; courtId: string } }>('/tenants/:id/courts/:courtId', async (req, reply: FastifyReply) => {
    return reply.send(await tenantService.deleteTenantCourt(req.params.id, req.params.courtId))
  })

  app.post<{ Params: { id: string } }>('/tenants/:id/users', async (req, reply: FastifyReply) => {
    const input = createTenantUserSchema.parse(req.body)

    const tenant = await prisma.tenant.findUnique({ where: { id: req.params.id } })
    if (!tenant) {
      return reply.status(404).send({ error: true, message: 'Tenant não encontrado', code: 'NOT_FOUND' })
    }

    const existing = await prisma.user.findUnique({ where: { email: input.email } })
    if (existing) {
      return reply.status(409).send({ error: true, message: 'Email já está em uso', code: 'CONFLICT' })
    }

    const passwordHash = await hashPassword(input.password)
    const user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
        role: input.role,
        tenantId: tenant.id,
      },
      select: { id: true, name: true, email: true, role: true, active: true, createdAt: true },
    })
    return reply.status(201).send(user)
  })

  // Edit any tenant user
  app.patch<{ Params: { id: string } }>('/users/:id', async (req, reply: FastifyReply) => {
    const input = z.object({
      name: z.string().min(1, 'Nome não pode ser vazio').optional(),
      role: z.enum(['ADMIN', 'OPERATOR'], { errorMap: () => ({ message: 'Cargo inválido. Use ADMIN ou OPERATOR' }) }).optional(),
      active: z.boolean().optional(),
      password: z.string().min(6, 'Senha deve ter no mínimo 6 caracteres').optional(),
    }).parse(req.body)

    const target = await prisma.user.findUnique({ where: { id: req.params.id }, select: { role: true } })
    if (!target || target.role === 'SUPERADMIN') {
      return reply.status(404).send({ error: true, message: 'Usuário não encontrado', code: 'NOT_FOUND' })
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

  // Delete any tenant user permanently. Blocked for the arena's last ADMIN so
  // a tenant is never left without anyone able to log in.
  app.delete<{ Params: { id: string } }>('/users/:id', async (req, reply: FastifyReply) => {
    const target = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: { id: true, name: true, role: true, tenantId: true },
    })
    if (!target || target.role === 'SUPERADMIN') {
      return reply.status(404).send({ error: true, message: 'Usuário não encontrado', code: 'NOT_FOUND' })
    }

    if (target.role === 'ADMIN' && target.tenantId) {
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

  // ---------- Financeiro ----------
  const financialQuerySchema = z.object({
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inicial inválida (use o formato AAAA-MM-DD)').optional(),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data final inválida (use o formato AAAA-MM-DD)').optional(),
  })

  app.get<{ Querystring: { startDate?: string; endDate?: string } }>('/financial', async (req, reply: FastifyReply) => {
    const { startDate, endDate } = financialQuerySchema.parse(req.query)

    const tenants = await prisma.tenant.findMany({ orderBy: { createdAt: 'desc' } })

    // MRR is recurring (all active tenants). Setup revenue is one-time, counted
    // by tenant creation date — filtered by the requested period when provided.
    let start: Date | null = null
    let end: Date | null = null
    if (startDate) start = new Date(startDate + 'T00:00:00')
    if (endDate) { end = new Date(endDate + 'T00:00:00'); end.setDate(end.getDate() + 1) }

    const inPeriod = (d: Date) => (!start || d >= start) && (!end || d < end)

    let mrr = 0
    let setupRevenue = 0
    let newTenantsInPeriod = 0

    for (const t of tenants) {
      if (t.active) mrr += Number(t.mrrValue)
      if (inPeriod(t.createdAt)) {
        setupRevenue += Number(t.setupFee)
        newTenantsInPeriod += 1
      }
    }

    const tenantsBilling = tenants.map((t) => ({
      id: t.id,
      name: t.name,
      active: t.active,
      mrrValue: Number(t.mrrValue),
      setupFee: Number(t.setupFee),
      createdAt: t.createdAt,
    }))

    return reply.send({
      totalTenants: tenants.length,
      activeTenants: tenants.filter((t) => t.active).length,
      mrr,
      arr: mrr * 12,
      setupRevenue,
      newTenantsInPeriod,
      tenants: tenantsBilling,
    })
  })

  // ---------- Master Key ----------
  // Senha mestra que permite o super admin acessar qualquer conta (suporte).
  app.get('/master-key', async (_req: FastifyRequest, reply: FastifyReply) => {
    const mk = await prisma.masterKey.findFirst({ orderBy: { createdAt: 'desc' } })
    return reply.send({ configured: !!mk, updatedAt: mk?.updatedAt ?? null })
  })

  app.put('/master-key', async (req: FastifyRequest, reply: FastifyReply) => {
    const { key } = z.object({ key: z.string().min(8, 'A senha mestra deve ter no mínimo 8 caracteres') }).parse(req.body)
    const keyHash = await hashPassword(key)
    await prisma.$transaction([
      prisma.masterKey.deleteMany({}),
      prisma.masterKey.create({ data: { keyHash, createdBy: req.user.id } }),
    ])
    return reply.send({ configured: true })
  })

  app.delete('/master-key', async (_req: FastifyRequest, reply: FastifyReply) => {
    await prisma.masterKey.deleteMany({})
    return reply.status(204).send()
  })

  // ---------- Suporte (tickets enviados pelos tenants) ----------
  app.get('/support/tickets', async (req: FastifyRequest<{ Querystring: {
    status?: string; tenantId?: string; page?: string; pageSize?: string
  } }>, reply: FastifyReply) => {
    const q = req.query
    const page = Math.max(1, parseInt(q.page ?? '1', 10) || 1)
    const pageSize = Math.min(100, Math.max(1, parseInt(q.pageSize ?? '20', 10) || 20))
    const where: Record<string, unknown> = {}
    if (q.status) where.status = q.status
    if (q.tenantId) where.tenantId = q.tenantId

    const [total, tickets] = await Promise.all([
      prisma.supportTicket.count({ where }),
      prisma.supportTicket.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { _count: { select: { messages: true } } },
      }),
    ])

    return reply.send({ tickets, total, page, pageSize, totalPages: Math.ceil(total / pageSize) })
  })

  app.patch<{ Params: { id: string } }>('/support/tickets/:id', async (req, reply: FastifyReply) => {
    const input = z.object({
      status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional(),
    }).parse(req.body)

    const existing = await prisma.supportTicket.findUnique({ where: { id: req.params.id } })
    if (!existing) {
      return reply.status(404).send({ error: true, message: 'Ticket não encontrado', code: 'NOT_FOUND' })
    }

    const ticket = await prisma.supportTicket.update({
      where: { id: req.params.id },
      data: input,
    })
    return reply.send(ticket)
  })

  app.get<{ Params: { id: string } }>('/support/tickets/:id/messages', async (req, reply: FastifyReply) => {
    const ticket = await prisma.supportTicket.findUnique({
      where: { id: req.params.id },
      select: { id: true, replyText: true, repliedAt: true, updatedAt: true },
    })
    if (!ticket) {
      return reply.status(404).send({ error: true, message: 'Ticket não encontrado', code: 'NOT_FOUND' })
    }
    return reply.send(await supportService.listTicketMessages(ticket.id, ticket))
  })

  app.post<{ Params: { id: string } }>('/support/tickets/:id/messages', async (req, reply: FastifyReply) => {
    const ticket = await prisma.supportTicket.findUnique({ where: { id: req.params.id }, select: { id: true } })
    if (!ticket) {
      return reply.status(404).send({ error: true, message: 'Ticket não encontrado', code: 'NOT_FOUND' })
    }
    const input = sendTicketMessageSchema.parse(req.body)
    const message = await supportService.addTicketMessage(ticket.id, {
      authorType: 'SUPPORT',
      authorName: getUser()?.name ?? 'Equipe ArenaHub',
      body: input.body,
      attachmentBase64: input.attachmentBase64 ?? null,
      attachmentName: input.attachmentName ?? null,
    })
    return reply.status(201).send(message)
  })

  // ---------- Auditoria global (todas as arenas) ----------
  app.get('/audit', async (req: FastifyRequest<{ Querystring: AuditQueryFilters }>, reply: FastifyReply) => {
    const { logs, total, page, pageSize, totalPages } = await queryAuditLogs(req.query)

    // Resolve tenant names for display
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

  // ---------- Integração de E-mail (Gmail OAuth2) ----------
  // Config global de envio de e-mail. Segredos nunca são retornados ao painel.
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

  // Gera a URL de consentimento do Google. O redirect_uri aponta para o callback
  // público do backend — usa BACKEND_URL quando configurada, em vez de confiar
  // no header Host da requisição.
  app.post('/email/auth-url', async (req: FastifyRequest, reply: FastifyReply) => {
    const base = env.BACKEND_URL ? env.BACKEND_URL.replace(/\/$/, '') : `${req.protocol}://${req.headers.host}`
    const redirectUri = `${base}/api/email/oauth/callback`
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

  // ---------- Contratos (geração + assinatura via ZapSign) ----------
  const contractSchema = z.object({
    clientName: z.string().min(1, 'Nome obrigatório').max(200),
    clientDocument: z.string().max(30).optional().nullable(),
    clientEmail: z.string().email('E-mail inválido').or(z.literal('')).optional().nullable(),
    clientPhone: z.string().max(30).optional().nullable(),
    clientAddress: z.string().max(300).optional().nullable(),
    title: z.string().max(200).optional(),
    serviceObject: z.string().max(2000).optional().nullable(),
    monthlyValue: z.coerce.number().min(0).optional(),
    paymentDay: z.coerce.number().int().min(1).max(31).optional().nullable(),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable().or(z.literal('')),
    durationMonths: z.coerce.number().int().min(0).optional().nullable(),
    bodyText: z.string().max(20000).optional().nullable(),
    notes: z.string().max(2000).optional().nullable(),
  })

  app.get('/contracts', async (req: FastifyRequest<{ Querystring: { status?: string; search?: string } }>, reply: FastifyReply) => {
    return reply.send(await contractService.listContracts(req.query))
  })

  app.get<{ Params: { id: string } }>('/contracts/:id', async (req, reply: FastifyReply) => {
    return reply.send(await contractService.getContract(req.params.id))
  })

  app.post('/contracts', async (req: FastifyRequest, reply: FastifyReply) => {
    const input = contractSchema.parse(req.body)
    const c = await contractService.createContract(
      { ...input, startDate: input.startDate || null },
      req.user.id,
    )
    return reply.status(201).send(c)
  })

  app.patch<{ Params: { id: string } }>('/contracts/:id', async (req, reply: FastifyReply) => {
    const input = contractSchema.partial().parse(req.body)
    const c = await contractService.updateContract(req.params.id, { ...input, startDate: input.startDate || null })
    return reply.send(c)
  })

  app.delete<{ Params: { id: string } }>('/contracts/:id', async (req, reply: FastifyReply) => {
    await contractService.deleteContract(req.params.id)
    return reply.status(204).send()
  })

  // Download do PDF gerado (rascunho/preview)
  app.get<{ Params: { id: string } }>('/contracts/:id/pdf', async (req, reply: FastifyReply) => {
    const { buffer, filename } = await contractService.generatePdf(req.params.id)
    return reply
      .header('Content-Type', 'application/pdf')
      .header('Content-Disposition', `attachment; filename="${filename}"`)
      .send(buffer)
  })

  // Enviar para assinatura (ZapSign)
  app.post<{ Params: { id: string } }>('/contracts/:id/send', async (req, reply: FastifyReply) => {
    return reply.send(await contractService.sendForSignature(req.params.id))
  })

  // Dar baixa manual (assinatura física ou fora do fluxo do ZapSign)
  app.post<{ Params: { id: string } }>('/contracts/:id/mark-signed', async (req, reply: FastifyReply) => {
    return reply.send(await contractService.markSigned(req.params.id))
  })

  // ---------- Configurações Comerciais (link padrão do Meet + mensagens) ----------
  app.get('/commercial-settings', async (_req: FastifyRequest, reply: FastifyReply) => {
    return reply.send(await commercialSettingsService.getSettings())
  })

  app.put('/commercial-settings', async (req: FastifyRequest, reply: FastifyReply) => {
    const { meetDefaultLink } = z.object({
      meetDefaultLink: z.string().url('Link inválido').or(z.literal('')).nullable().optional(),
    }).parse(req.body)
    return reply.send(await commercialSettingsService.updateSettings(meetDefaultLink || null))
  })

  app.get('/commercial-message-templates', async (_req: FastifyRequest, reply: FastifyReply) => {
    return reply.send(await commercialSettingsService.listMessageTemplates())
  })

  app.put<{ Params: { key: string } }>('/commercial-message-templates/:key', async (req, reply: FastifyReply) => {
    const { label, body } = z.object({
      label: z.string().min(1, 'Nome obrigatório').max(100),
      body: z.string().min(1, 'Texto obrigatório').max(2000),
    }).parse(req.body)
    return reply.send(await commercialSettingsService.updateMessageTemplate(req.params.key, label, body))
  })

  // ---------- Integrações (ZapSign) ----------
  app.get('/integrations/zapsign', async (_req: FastifyRequest, reply: FastifyReply) => {
    return reply.send(await zapsignService.getConfig())
  })

  app.put('/integrations/zapsign', async (req: FastifyRequest, reply: FastifyReply) => {
    const input = z.object({
      apiToken: z.string().max(400).optional(),
      sandbox: z.boolean().optional(),
      active: z.boolean().optional(),
    }).parse(req.body)
    return reply.send(await zapsignService.setConfig(input))
  })

  // ---------- Integrações (Asaas — pagamentos) ----------
  app.get('/integrations/asaas', async (_req: FastifyRequest, reply: FastifyReply) => {
    return reply.send(await asaasService.getConfig())
  })

  app.put('/integrations/asaas', async (req: FastifyRequest, reply: FastifyReply) => {
    const input = z.object({
      apiKey: z.string().max(600).optional(),
      sandbox: z.boolean().optional(),
      active: z.boolean().optional(),
    }).parse(req.body)
    return reply.send(await asaasService.setConfig(input))
  })

  // Testa a API key do Asaas (consulta /myAccount).
  app.post('/integrations/asaas/test', async (_req: FastifyRequest, reply: FastifyReply) => {
    return reply.send(await asaasService.testConnection())
  })

  // ---------- Integrações (WhatsApp Cloud API — App global pra Coexistência) ----------
  app.get('/integrations/whatsapp-cloud', async (_req: FastifyRequest, reply: FastifyReply) => {
    return reply.send(await whatsappCloudService.getGlobalConfig())
  })

  app.put('/integrations/whatsapp-cloud', async (req: FastifyRequest, reply: FastifyReply) => {
    const input = z.object({
      appId: z.string().max(60).optional(),
      appSecret: z.string().max(200).optional(),
      embeddedSignupConfigId: z.string().max(60).optional(),
      webhookVerifyToken: z.string().max(200).optional(),
      active: z.boolean().optional(),
    }).parse(req.body)
    return reply.send(await whatsappCloudService.setGlobalConfig(input))
  })

  // ---------- Contas de pagamento por arena (subcontas Asaas) ----------
  app.get('/payments/accounts', async (_req: FastifyRequest, reply: FastifyReply) => {
    const [tenants, accounts] = await Promise.all([
      prisma.tenant.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, email: true } }),
      prisma.tenantPaymentAccount.findMany(),
    ])
    const map = new Map(accounts.map((a) => [a.tenantId, a]))
    return reply.send(
      tenants.map((t) => {
        const a = map.get(t.id)
        return {
          tenantId: t.id,
          name: t.name,
          email: t.email,
          payment: {
            configured: !!a?.asaasApiKeyEnc,
            walletId: a?.asaasWalletId ?? null,
            status: a?.status ?? 'NONE',
            lastError: a?.lastError ?? null,
          },
        }
      }),
    )
  })

  app.post<{ Params: { tenantId: string } }>('/payments/accounts/:tenantId', async (req, reply: FastifyReply) => {
    const input = z.object({
      name: z.string().min(1).max(200),
      email: z.string().email('E-mail inválido'),
      cpfCnpj: z.string().min(11).max(20),
      mobilePhone: z.string().min(10).max(20),
      incomeValue: z.coerce.number().min(0),
      address: z.string().min(1).max(200),
      addressNumber: z.string().min(1).max(20),
      province: z.string().min(1).max(100),
      postalCode: z.string().min(8).max(9),
      birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')),
      companyType: z.enum(['MEI', 'LIMITED', 'INDIVIDUAL', 'ASSOCIATION']).optional(),
    }).parse(req.body)
    return reply.send(await asaasService.createSubaccount(req.params.tenantId, { ...input, birthDate: input.birthDate || undefined }))
  })

  app.get<{ Params: { tenantId: string } }>('/payments/accounts/:tenantId', async (req, reply: FastifyReply) => {
    return reply.send(await asaasService.getTenantPayment(req.params.tenantId))
  })
}
