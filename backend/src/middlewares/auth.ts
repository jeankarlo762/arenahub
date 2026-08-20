import { FastifyRequest, FastifyReply } from 'fastify'
import { verifyAccessToken } from '../utils/token'
import { prisma } from '../config/database'
import { setTenant, setUser } from '../config/tenant-context'

declare module 'fastify' {
  interface FastifyRequest {
    user: {
      id: string
      email: string
      role: string
      tenantId: string | null
    }
  }
}

export async function authenticate(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const authHeader = request.headers.authorization

  if (!authHeader?.startsWith('Bearer ')) {
    reply.status(401).send({ error: true, message: 'Token não fornecido', code: 'UNAUTHORIZED' })
    return
  }

  const token = authHeader.slice(7)

  try {
    const payload = verifyAccessToken(token)

    // The password-reset token (role: 'RESET') is only meant to authorize a
    // single call to POST /reset-password, not general API access.
    if (payload.role === 'RESET') {
      reply.status(401).send({ error: true, message: 'Token inválido ou expirado', code: 'TOKEN_EXPIRED' })
      return
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true, name: true, email: true, role: true, active: true, tenantId: true,
        tenant: { select: { active: true } },
      },
    })

    if (!user || !user.active) {
      reply.status(401).send({ error: true, message: 'Usuário inativo ou não encontrado', code: 'UNAUTHORIZED' })
      return
    }

    // Non-superadmin users must belong to a tenant. Fail closed otherwise.
    if (user.role !== 'SUPERADMIN' && !user.tenantId) {
      reply.status(403).send({ error: true, message: 'Usuário sem arena vinculada', code: 'NO_TENANT' })
      return
    }

    // Block access as soon as the user's arena is deactivated, even for
    // sessions/tokens issued before the deactivation happened.
    if (user.role !== 'SUPERADMIN' && user.tenant?.active === false) {
      reply.status(403).send({ error: true, message: 'Arena desativada. Acesso bloqueado — contate o suporte.', code: 'TENANT_INACTIVE' })
      return
    }

    request.user = { id: user.id, email: user.email, role: user.role, tenantId: user.tenantId }

    // Record the acting user for the audit trail.
    setUser({ id: user.id, name: user.name, email: user.email, role: user.role })

    // Activate tenant isolation for the rest of this request.
    if (user.tenantId) {
      setTenant(user.tenantId)
    }
  } catch {
    reply.status(401).send({ error: true, message: 'Token inválido ou expirado', code: 'TOKEN_EXPIRED' })
  }
}

export async function requireAdmin(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (request.user?.role !== 'ADMIN' && request.user?.role !== 'SUPERADMIN') {
    return reply.status(403).send({ error: true, message: 'Permissão insuficiente', code: 'FORBIDDEN' })
  }
}

// Bloqueia rotas de CRUD de tenant para o super admin (tenantId null) — sem
// isso o middleware de isolamento do Prisma pula o filtro tenantId por
// completo e mistura dados de todas as arenas. O super admin deve usar as
// rotas dedicadas em superadmin.routes.ts.
export async function requireTenant(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (!request.user?.tenantId) {
    return reply.status(403).send({ error: true, message: 'Rota exclusiva de usuários vinculados a uma arena', code: 'FORBIDDEN' })
  }
}

export async function requireSuperAdmin(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (request.user?.role !== 'SUPERADMIN') {
    return reply.status(403).send({ error: true, message: 'Acesso restrito ao super administrador', code: 'FORBIDDEN' })
  }
}
