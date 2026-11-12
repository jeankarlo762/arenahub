import { describe, it, expect, vi, beforeEach } from 'vitest'
import Fastify from 'fastify'

const tenants = vi.hoisted(() => ({
  createOrReactivateTenant: vi.fn(),
  deleteTenantCompletely: vi.fn(),
  getTenantDashboardSummary: vi.fn(),
  listTenantCourts: vi.fn(),
  deleteTenantCourt: vi.fn(),
}))
const db = vi.hoisted(() => ({
  tenant: { findMany: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
  user: { findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn(), delete: vi.fn(), update: vi.fn() },
  masterKey: { deleteMany: vi.fn(), create: vi.fn(), findFirst: vi.fn() },
  systemAlert: { findMany: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
  $transaction: vi.fn(),
}))
vi.mock('../shared/config/database', () => ({ prisma: db }))
vi.mock('../services/tenant.service', () => tenants)
vi.mock('../services/email.service', () => ({}))
vi.mock('../services/whatsapp-cloud.service', () => ({}))
vi.mock('../services/audit.service', () => ({ queryAuditLogs: vi.fn() }))

import { env } from '../shared/config/env'
import { crmAdminRoutes } from './crm-admin.routes'

const KEY = 'k'.repeat(40)
const actor = Buffer.from(JSON.stringify({ id: 'u-crm', name: 'Ana', email: 'ana@grupomk.com' })).toString('base64')

async function app() {
  const a = Fastify()
  await a.register(crmAdminRoutes, { prefix: '/api/integrations/crm/admin' })
  return a
}
const call = async (method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, payload?: object, headers: Record<string, string> = { 'x-api-key': KEY }) =>
  (await app()).inject({ method, url: `/api/integrations/crm/admin${url}`, payload, headers })

beforeEach(() => {
  vi.clearAllMocks()
  Object.assign(env, { CRM_PROVISION_API_KEY: KEY, BACKEND_URL: undefined })
  db.$transaction.mockImplementation(async (ops: unknown[]) => Promise.all(ops))
})

describe('API de administração das arenas (módulo ArenaHub do CRM)', () => {
  it('exige a chave do CRM: sem chave 401, chave errada 401, integração desligada 503', async () => {
    expect((await call('GET', '/tenants', undefined, {})).statusCode).toBe(401)
    expect((await call('GET', '/tenants', undefined, { 'x-api-key': 'x'.repeat(40) })).statusCode).toBe(401)
    Object.assign(env, { CRM_PROVISION_API_KEY: undefined })
    expect((await call('GET', '/tenants')).statusCode).toBe(503)
    expect(db.tenant.findMany).not.toHaveBeenCalled()
  })

  it('lista as arenas de todos os tenants', async () => {
    db.tenant.findMany.mockResolvedValue([{ id: 't1', name: 'Arena', _count: { users: 3 } }])
    const res = await call('GET', '/tenants')
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual([{ id: 't1', name: 'Arena', _count: { users: 3 } }])
  })

  it('cria arena sem vincular lead (o comercial agora é do CRM) e responde 201', async () => {
    tenants.createOrReactivateTenant.mockResolvedValue({ tenant: { id: 't1', name: 'Arena' }, reactivated: false })
    const res = await call('POST', '/tenants', { name: 'Arena', email: 'Dono@Arena.com' })
    expect(res.statusCode).toBe(201)
    expect(tenants.createOrReactivateTenant).toHaveBeenCalledWith(expect.objectContaining({ email: 'dono@arena.com', expiresAt: null }))
  })

  it('reativar arena com acesso temporário vencido a torna permanente', async () => {
    db.tenant.findUnique.mockResolvedValue({ id: 't1', trialExpiresAt: new Date(Date.now() - 60_000) })
    db.tenant.update.mockImplementation(async ({ data }: { data: object }) => ({ id: 't1', ...data }))
    const res = await call('PATCH', '/tenants/t1', { active: true })
    expect(res.statusCode).toBe(200)
    expect(db.tenant.update).toHaveBeenCalledWith({ where: { id: 't1' }, data: { active: true, trialExpiresAt: null } })
  })

  it('usuários: lista só contas de arena e não altera contas sem arena', async () => {
    db.user.findMany.mockResolvedValue([])
    await call('GET', '/users')
    expect(db.user.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { tenantId: { not: null } } }))

    db.user.findUnique.mockResolvedValue({ tenantId: null })
    expect((await call('PATCH', '/users/u-legado', { active: false })).statusCode).toBe(404)
    expect(db.user.update).not.toHaveBeenCalled()
  })

  it('não rebaixa nem desativa o único administrador ativo da arena', async () => {
    db.user.findUnique.mockResolvedValue({ id: 'u1', role: 'ADMIN', active: true, tenantId: 't1' })
    db.user.count.mockResolvedValue(0)
    expect((await call('PATCH', '/users/u1', { role: 'OPERATOR' })).statusCode).toBe(409)
    expect((await call('PATCH', '/users/u1', { active: false })).statusCode).toBe(409)
    expect(db.user.update).not.toHaveBeenCalled()

    db.user.update.mockResolvedValue({ id: 'u1', name: 'Novo nome' })
    expect((await call('PATCH', '/users/u1', { name: 'Novo nome' })).statusCode).toBe(200)
  })

  it('não exclui o último administrador da arena', async () => {
    db.user.findUnique.mockResolvedValue({ id: 'u1', role: 'ADMIN', tenantId: 't1' })
    db.user.count.mockResolvedValue(0)
    const res = await call('DELETE', '/users/u1')
    expect(res.statusCode).toBe(409)
    expect(db.user.delete).not.toHaveBeenCalled()
  })

  it('master key registra quem, no CRM, definiu a senha', async () => {
    db.masterKey.deleteMany.mockResolvedValue({ count: 1 })
    db.masterKey.create.mockResolvedValue({})
    const res = await call('PUT', '/master-key', { key: 'uma-senha-mestra-longa' }, { 'x-api-key': KEY, 'x-crm-user': actor })
    expect(res.statusCode).toBe(200)
    expect(db.masterKey.create.mock.calls[0][0].data.createdBy).toBe('crm:ana@grupomk.com')
    expect(db.masterKey.create.mock.calls[0][0].data.keyHash).not.toContain('uma-senha')
  })

  it('alertas: lista os não resolvidos de todas as arenas e resolve por id', async () => {
    db.systemAlert.findMany.mockResolvedValue([{ id: 'a1', tenantId: null }])
    expect((await call('GET', '/alerts')).json()).toEqual([{ id: 'a1', tenantId: null }])
    expect(db.systemAlert.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { resolved: false } }))

    db.systemAlert.findUnique.mockResolvedValue(null)
    expect((await call('PATCH', '/alerts/nao-existe/resolve')).statusCode).toBe(404)
  })

  it('conectar o Gmail exige BACKEND_URL (o Host da chamada é o do CRM, não o público)', async () => {
    const res = await call('POST', '/email/auth-url')
    expect(res.statusCode).toBe(409)
    expect(res.json().message).toContain('BACKEND_URL')
  })
})
