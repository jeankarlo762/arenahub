import { FastifyRequest, FastifyReply } from 'fastify'
import { prisma } from '../config/database'

// Módulos adicionados depois que tenants já tinham modulesConfig salvo no
// banco — mesma lista/mesmo motivo de NEW_MODULES_ON_BY_DEFAULT em
// frontend/src/config/modules.ts. Sem isso, um tenant antigo veria o item no
// menu (o frontend já injeta o módulo novo na hora de ler) mas levaria 403
// aqui, porque o JSON gravado no banco ainda não tem a chave. Só vale para
// módulos que o painel (módulo ArenaHub do CRM) ainda não conhecia (`known`): se ele desligou o
// módulo de propósito, o 403 tem que valer. Mantenha as duas listas em sync.
const NEW_MODULES_ON_BY_DEFAULT = ['landingpage']

/**
 * Reforça no backend a mesma configuração de módulos liberados que hoje só
 * controla a visibilidade do menu no frontend (Tenant.modulesConfig, JSON
 * { admin: string[], operator: string[] }). Deve
 * rodar depois de `authenticate` + `requireTenant`.
 */
export function requireModule(moduleKey: string) {
  return async function (request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const user = request.user
    if (!user) {
      reply.status(401).send({ error: true, message: 'Não autenticado', code: 'UNAUTHORIZED' })
      return
    }
    const tenant = await prisma.tenant.findUnique({
      where: { id: user.tenantId as string },
      select: { modulesConfig: true },
    })

    let allowed: string[] = []
    try {
      const parsed = tenant?.modulesConfig ? JSON.parse(tenant.modulesConfig) : null
      const bucket = user.role === 'OPERATOR' ? parsed?.operator : parsed?.admin
      allowed = Array.isArray(bucket) ? [...bucket] : []
      // Mesmo patch de withNewModules() no frontend — só o balde admin.
      if (user.role !== 'OPERATOR') {
        const known: string[] = Array.isArray(parsed?.known) ? parsed.known : []
        for (const key of NEW_MODULES_ON_BY_DEFAULT) {
          if (!allowed.includes(key) && !known.includes(key)) allowed.push(key)
        }
      }
    } catch {
      allowed = []
    }

    // Sem modulesConfig salvo ainda (tenant novo) = comportamento igual ao
    // frontend hoje (parseModulesConfig cai no default liberado) — só nega
    // quando existe uma configuração explícita que exclui o módulo.
    if (tenant?.modulesConfig && !allowed.includes(moduleKey)) {
      reply.status(403).send({ error: true, message: 'Módulo não liberado para esta conta', code: 'MODULE_FORBIDDEN' })
    }
  }
}
