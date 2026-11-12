import { z } from 'zod'
import { prisma } from '../shared/config/database'

const dateFieldSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida (use o formato AAAA-MM-DD)')
  .optional()

const dateRangeSchema = z.object({
  startDate: dateFieldSchema,
  endDate: dateFieldSchema,
})

export interface AuditQueryFilters {
  page?: string
  pageSize?: string
  tenantId?: string
  entity?: string
  action?: string
  search?: string
  startDate?: string
  endDate?: string
}

export interface AuditQueryScope {
  // Quando informado (mesmo `null`), força o filtro por esse tenant e ignora
  // `filters.tenantId`. Omitir para consultas globais (módulo ArenaHub do CRM).
  tenantId?: string | null
  // Busca por texto (userName/userEmail/summary) sem diferenciar maiúsculas.
  caseInsensitiveSearch?: boolean
}

export async function queryAuditLogs(filters: AuditQueryFilters, scope: AuditQueryScope = {}) {
  const { startDate, endDate } = dateRangeSchema.parse({
    startDate: filters.startDate,
    endDate: filters.endDate,
  })

  const page = Math.max(1, parseInt(filters.page ?? '1', 10) || 1)
  const pageSize = Math.min(100, Math.max(1, parseInt(filters.pageSize ?? '50', 10) || 50))

  const where: Record<string, unknown> = {}
  if ('tenantId' in scope) {
    where.tenantId = scope.tenantId
  } else if (filters.tenantId) {
    where.tenantId = filters.tenantId
  }
  if (filters.entity) where.entity = filters.entity
  if (filters.action) where.action = filters.action
  if (filters.search) {
    const textFilter = (value: string) =>
      scope.caseInsensitiveSearch ? { contains: value, mode: 'insensitive' as const } : { contains: value }
    where.OR = [
      { userName: textFilter(filters.search) },
      { userEmail: textFilter(filters.search) },
      { summary: textFilter(filters.search) },
    ]
  }
  if (startDate || endDate) {
    where.createdAt = {
      ...(startDate ? { gte: new Date(`${startDate}T00:00:00`) } : {}),
      ...(endDate ? { lte: new Date(`${endDate}T23:59:59`) } : {}),
    }
  }

  const [total, logs] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ])

  return { logs, total, page, pageSize, totalPages: Math.ceil(total / pageSize) }
}
