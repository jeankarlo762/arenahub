import { FastifyRequest, FastifyReply } from 'fastify'
import { verifyAccessToken } from '../security/token'
import { prisma } from '../config/database'
import { setTenant, setUnit, setUser } from '../config/tenant-context'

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

    // Every user must belong to a tenant (arena administration lives in the CRM). Fail closed otherwise.
    if (!user.tenantId) {
      reply.status(403).send({ error: true, message: 'Usuário sem arena vinculada', code: 'NO_TENANT' })
      return
    }

    // Block access as soon as the user's arena is deactivated, even for
    // sessions/tokens issued before the deactivation happened.
    if (user.tenant?.active === false) {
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

    // Módulo de Unidades: o front escolhe a unidade ativa (ou "todas") via
    // este header. Sem header = sem filtro = visão agregada — comportamento
    // idêntico ao de hoje pra tenants com uma unidade só. Validamos que a
    // unidade pertence ao mesmo tenant do usuário logado antes de ativá-la,
    // pra um header forjado não vazar dados de outra arena.
    const unitHeader = request.headers['x-unit-id']
    const unitId = Array.isArray(unitHeader) ? unitHeader[0] : unitHeader
    if (unitId && user.tenantId) {
      const unit = await prisma.unit.findFirst({ where: { id: unitId, tenantId: user.tenantId }, select: { id: true } })
      if (unit) setUnit(unit.id)
    }
  } catch {
    reply.status(401).send({ error: true, message: 'Token inválido ou expirado', code: 'TOKEN_EXPIRED' })
  }
}

export async function requireAdmin(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (request.user?.role !== 'ADMIN') {
    return reply.status(403).send({ error: true, message: 'Permissão insuficiente', code: 'FORBIDDEN' })
  }
}

// Defesa extra nas rotas de CRUD de tenant: sem tenantId o middleware de
// isolamento do Prisma pularia o filtro e misturaria dados de todas as arenas.
// (`authenticate` já recusa usuários sem arena.)
export async function requireTenant(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (!request.user?.tenantId) {
    return reply.status(403).send({ error: true, message: 'Rota exclusiva de usuários vinculados a uma arena', code: 'FORBIDDEN' })
  }
}
