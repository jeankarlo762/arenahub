import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { prisma } from '../shared/config/database'
import { authenticate, requireAdmin } from '../shared/http/auth'
import { queryAuditLogs, type AuditQueryFilters } from '../services/audit.service'

export async function auditRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate)
  app.addHook('preHandler', requireAdmin)

  // GET /api/audit — paginated audit trail for the current tenant
  app.get('/', async (req: FastifyRequest<{ Querystring: AuditQueryFilters }>, reply: FastifyReply) => {
    // AuditLog is not a TENANT_MODEL, so scope it explicitly.
    const result = await queryAuditLogs(req.query, { tenantId: req.user.tenantId, caseInsensitiveSearch: true })
    return reply.send(result)
  })

  // GET /api/audit/entities — distinct entity types present (for filter dropdown)
  app.get('/entities', async (req: FastifyRequest, reply: FastifyReply) => {
    const rows = await prisma.auditLog.findMany({
      where: { tenantId: req.user.tenantId },
      distinct: ['entity'],
      select: { entity: true },
      orderBy: { entity: 'asc' },
    })
    return reply.send(rows.map((r) => r.entity))
  })
}
