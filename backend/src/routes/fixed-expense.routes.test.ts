import { describe, it, expect, vi, beforeEach } from 'vitest'
import Fastify from 'fastify'

const db = vi.hoisted(() => ({
  fixedExpense: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
}))
vi.mock('../shared/config/database', () => ({ prisma: db }))
vi.mock('../shared/http/auth', () => ({
  authenticate: async (req: { user?: unknown }) => { req.user = { id: 'u1', email: 'a@a.com', role: 'ADMIN', tenantId: 't1' } },
  requireAdmin: async () => {},
  requireTenant: async () => {},
}))

import { financialRoutes } from './financial.routes'
import { errorHandler } from '../shared/http/error-handler'

const row = (over: Record<string, unknown> = {}) => ({
  id: 'e1', tenantId: 't1', unitId: null, name: 'Aluguel', category: 'RENT', amount: '3500.5', dueDay: 5,
  active: true, notes: null, createdAt: new Date(), updatedAt: new Date(), ...over,
})

async function buildApp() {
  const app = Fastify()
  app.setErrorHandler(errorHandler)
  await app.register(financialRoutes, { prefix: '/api/financial' })
  return app
}

beforeEach(() => {
  vi.clearAllMocks()
  db.fixedExpense.findMany.mockResolvedValue([row()])
  db.fixedExpense.findFirst.mockResolvedValue({ id: 'e1' })
  db.fixedExpense.create.mockImplementation(async ({ data }) => row(data))
  db.fixedExpense.update.mockImplementation(async ({ data }) => row(data))
  db.fixedExpense.delete.mockResolvedValue(row())
})

describe('GET /api/financial/expenses', () => {
  it('lista ordenada por vencimento e devolve o valor como número', async () => {
    const app = await buildApp()
    const res = await app.inject({ method: 'GET', url: '/api/financial/expenses' })
    expect(res.statusCode).toBe(200)
    expect(res.json()[0]).toMatchObject({ id: 'e1', amount: 3500.5 })
    expect(db.fixedExpense.findMany).toHaveBeenCalledWith({ where: {}, orderBy: [{ dueDay: 'asc' }, { name: 'asc' }] })
    await app.close()
  })

  it('filtra por active=false', async () => {
    const app = await buildApp()
    await app.inject({ method: 'GET', url: '/api/financial/expenses?active=false' })
    expect(db.fixedExpense.findMany.mock.calls[0][0].where).toEqual({ active: false })
    await app.close()
  })

  it('rejeita active inválido', async () => {
    const app = await buildApp()
    const res = await app.inject({ method: 'GET', url: '/api/financial/expenses?active=talvez' })
    expect(res.statusCode).toBe(400)
    await app.close()
  })
})

describe('POST /api/financial/expenses', () => {
  it('cadastra com padrões (categoria OTHER, ativa) e arredonda para centavos', async () => {
    const app = await buildApp()
    const res = await app.inject({ method: 'POST', url: '/api/financial/expenses', payload: { name: '  Internet  ', amount: '199.999', dueDay: 10 } })
    expect(res.statusCode).toBe(201)
    expect(db.fixedExpense.create).toHaveBeenCalledWith({
      data: { name: 'Internet', category: 'OTHER', amount: 200, dueDay: 10, active: true, notes: null },
    })
    await app.close()
  })

  it.each([
    ['sem nome', { amount: 10, dueDay: 5 }],
    ['nome em branco', { name: '   ', amount: 10, dueDay: 5 }],
    ['valor zero', { name: 'x', amount: 0, dueDay: 5 }],
    ['valor negativo', { name: 'x', amount: -5, dueDay: 5 }],
    ['valor não numérico', { name: 'x', amount: 'abc', dueDay: 5 }],
    ['dia 0', { name: 'x', amount: 10, dueDay: 0 }],
    ['dia 32', { name: 'x', amount: 10, dueDay: 32 }],
    ['dia fracionado', { name: 'x', amount: 10, dueDay: 5.5 }],
    ['categoria inexistente', { name: 'x', amount: 10, dueDay: 5, category: 'LAZER' }],
    ['observação enorme', { name: 'x', amount: 10, dueDay: 5, notes: 'a'.repeat(501) }],
  ])('rejeita %s com 400 e não grava', async (_label, payload) => {
    const app = await buildApp()
    const res = await app.inject({ method: 'POST', url: '/api/financial/expenses', payload })
    expect(res.statusCode).toBe(400)
    expect(db.fixedExpense.create).not.toHaveBeenCalled()
    await app.close()
  })
})

describe('PATCH /api/financial/expenses/:id', () => {
  it('atualiza só os campos enviados (pausar não mexe no resto)', async () => {
    const app = await buildApp()
    const res = await app.inject({ method: 'PATCH', url: '/api/financial/expenses/e1', payload: { active: false } })
    expect(res.statusCode).toBe(200)
    expect(db.fixedExpense.update).toHaveBeenCalledWith({ where: { id: 'e1' }, data: { active: false } })
    await app.close()
  })

  it('limpa observação com string vazia e valida os campos enviados', async () => {
    const app = await buildApp()
    await app.inject({ method: 'PATCH', url: '/api/financial/expenses/e1', payload: { notes: '' } })
    expect(db.fixedExpense.update.mock.calls[0][0].data).toEqual({ notes: null })

    const bad = await app.inject({ method: 'PATCH', url: '/api/financial/expenses/e1', payload: { dueDay: 40 } })
    expect(bad.statusCode).toBe(400)
    await app.close()
  })

  it('404 quando a despesa não existe nesta arena', async () => {
    db.fixedExpense.findFirst.mockResolvedValue(null)
    const app = await buildApp()
    const res = await app.inject({ method: 'PATCH', url: '/api/financial/expenses/outra', payload: { active: false } })
    expect(res.statusCode).toBe(404)
    expect(db.fixedExpense.update).not.toHaveBeenCalled()
    await app.close()
  })
})

describe('DELETE /api/financial/expenses/:id', () => {
  it('exclui e responde 204', async () => {
    const app = await buildApp()
    const res = await app.inject({ method: 'DELETE', url: '/api/financial/expenses/e1' })
    expect(res.statusCode).toBe(204)
    expect(db.fixedExpense.delete).toHaveBeenCalledWith({ where: { id: 'e1' } })
    await app.close()
  })

  it('404 quando não existe', async () => {
    db.fixedExpense.findFirst.mockResolvedValue(null)
    const app = await buildApp()
    const res = await app.inject({ method: 'DELETE', url: '/api/financial/expenses/x' })
    expect(res.statusCode).toBe(404)
    expect(db.fixedExpense.delete).not.toHaveBeenCalled()
    await app.close()
  })
})
