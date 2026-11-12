import { describe, it, expect, vi, beforeEach } from 'vitest'
import Fastify from 'fastify'

const core = vi.hoisted(() => ({ provisionTenantCore: vi.fn() }))
const tenants = vi.hoisted(() => ({ createOrReactivateTenant: vi.fn() }))
const db = vi.hoisted(() => ({
  user: { findMany: vi.fn() },
  tenant: { findUnique: vi.fn() },
}))
vi.mock('../shared/config/database', () => ({ prisma: db }))
vi.mock('../services/tenant-provisioning.service', async (orig) => ({ ...(await orig<typeof import('../services/tenant-provisioning.service')>()), provisionTenantCore: core.provisionTenantCore }))
vi.mock('../services/tenant.service', () => tenants)

import { env } from '../shared/config/env'
import { crmIntegrationRoutes } from './crm-integration.routes'

const KEY = 'k'.repeat(40)
const fields = [
  { id: 'quadras', fieldType: 'COURTS_LIST' }, { id: 'horarios', fieldType: 'BUSINESS_HOURS' }, { id: 'usuarios', fieldType: 'USERS' },
]
const body = (tenantId: string | null = null) => ({
  customer: { id: 'c1', name: 'Arena', contactName: 'Maria', email: 'maria@arena.com', phone: '48999123456', document: null, mrrValue: 199, setupFee: 0, tenantId },
  fields,
  answers: {
    quadras: [{ name: 'Q1', type: 'Beach' }],
    horarios: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ dayOfWeek: d, openTime: '08:00', closeTime: '22:00', active: true, bufferMinutes: 0 })),
    usuarios: [{ name: 'Maria', email: 'maria@arena.com', role: 'ADMIN' }],
  },
})

async function app() {
  const a = Fastify()
  await a.register(crmIntegrationRoutes, { prefix: '/api/integrations/crm' })
  return a
}
// key = null envia a requisição sem a chave (undefined cairia no valor padrão)
const call = async (payload: unknown, key: string | null = KEY) =>
  (await app()).inject({ method: 'POST', url: '/api/integrations/crm/provision', payload: payload as object, headers: key ? { 'x-api-key': key } : {} })

beforeEach(() => {
  vi.clearAllMocks()
  Object.assign(env, { CRM_PROVISION_API_KEY: KEY })
  db.user.findMany.mockResolvedValue([])
  db.tenant.findUnique.mockResolvedValue({ id: 't1' })
})

describe('POST /api/integrations/crm/provision', () => {
  it('chave ausente ou errada: 401; integração desligada: 503; corpo vazio com chave certa: 400 (é o teste de conexão do CRM)', async () => {
    expect((await call(body(), null)).statusCode).toBe(401)
    expect((await call(body(), 'x'.repeat(40))).statusCode).toBe(401)
    expect((await call({})).statusCode).toBe(400)
    Object.assign(env, { CRM_PROVISION_API_KEY: undefined })
    expect((await call(body())).statusCode).toBe(503)
  })

  it('primeira execução: configura e devolve as senhas geradas dos usuários do briefing', async () => {
    core.provisionTenantCore.mockResolvedValue({ skipped: false })
    const res = await call(body('t1'))
    expect(res.statusCode).toBe(200)
    const out = res.json()
    expect(out).toMatchObject({ tenantId: 't1', alreadyProvisioned: false })
    expect(out.generatedPasswords).toHaveLength(1)
    expect(out.generatedPasswords[0]).toMatchObject({ email: 'maria@arena.com' })
    expect(out.generatedPasswords[0].password.length).toBeGreaterThanOrEqual(6)
  })

  it('reexecução num tenant já configurado: avisa e NÃO devolve senhas (nenhum usuário foi criado)', async () => {
    core.provisionTenantCore.mockResolvedValue({ skipped: true })
    const out = (await call(body('t1'))).json()
    expect(out).toEqual({ tenantId: 't1', generatedPasswords: [], alreadyProvisioned: true })
  })

  it('erro inesperado DEPOIS de criar a arena: responde 500 com o tenantId, sem vazar a mensagem interna', async () => {
    tenants.createOrReactivateTenant.mockResolvedValue({ tenant: { id: 't-novo' } })
    core.provisionTenantCore.mockRejectedValue(new Error('conexão com o banco caiu: senha=segredo'))
    const res = await call(body(null))
    expect(res.statusCode).toBe(500)
    expect(res.json()).toMatchObject({ error: true, code: 'PROVISION_FAILED', tenantId: 't-novo' })
    expect(res.body).not.toContain('segredo')
  })

  it('erro de validação (4xx) continua com a mensagem original e o tenantId', async () => {
    core.provisionTenantCore.mockRejectedValue(Object.assign(new Error('Link público já está em uso por outra arena — escolha outro'), { statusCode: 400 }))
    const res = await call(body('t1'))
    expect(res.statusCode).toBe(400)
    expect(res.json()).toMatchObject({ message: expect.stringContaining('Link público'), tenantId: 't1' })
  })
})
