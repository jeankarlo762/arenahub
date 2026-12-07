import { describe, it, expect, vi, beforeEach } from 'vitest'
import Fastify from 'fastify'

const db = vi.hoisted(() => ({
  tenant: { findUnique: vi.fn() },
  tenantLogo: { findUnique: vi.fn(), deleteMany: vi.fn(), create: vi.fn() },
  $transaction: vi.fn(),
}))
vi.mock('../shared/config/database', () => ({ prisma: db }))

const auth = vi.hoisted(() => ({ role: 'ADMIN' as 'ADMIN' | 'OPERATOR' }))
vi.mock('../shared/http/auth', () => ({
  authenticate: async (req: { user?: unknown }) => { req.user = { id: 'u1', email: 'a@a.com', role: auth.role, tenantId: 't1' } },
  requireAdmin: async (req: { user: { role: string } }, reply: { status: (n: number) => { send: (b: unknown) => void } }) => {
    if (req.user.role !== 'ADMIN') return reply.status(403).send({ message: 'Acesso restrito' })
  },
}))

import { settingsRoutes } from './settings.routes'
import { errorHandler } from '../shared/http/error-handler'
import { detectImageMime, getLogoRaw, MAX_LOGO_BYTES } from '../services/arena-logo.service'

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 1)])
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40, 2)])
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(20)])
const b64 = (b: Buffer) => b.toString('base64')

async function buildApp() {
  const app = Fastify({ bodyLimit: 8 * 1024 * 1024 })
  app.setErrorHandler(errorHandler)
  await app.register(settingsRoutes, { prefix: '/api/settings' })
  return app
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.role = 'ADMIN'
  db.$transaction.mockImplementation(async (ops: Promise<unknown>[]) => Promise.all(ops))
  db.tenantLogo.deleteMany.mockResolvedValue({ count: 1 })
  db.tenantLogo.create.mockResolvedValue({ id: 'logo-novo' })
})

describe('detectImageMime', () => {
  it('reconhece PNG, JPEG e WEBP pelos bytes', () => {
    expect(detectImageMime(PNG)).toBe('image/png')
    expect(detectImageMime(JPEG)).toBe('image/jpeg')
    expect(detectImageMime(WEBP)).toBe('image/webp')
  })
  it('recusa SVG, HTML, texto e buffers curtos', () => {
    expect(detectImageMime(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).toBeNull()
    expect(detectImageMime(Buffer.from('<html></html>'))).toBeNull()
    expect(detectImageMime(Buffer.from('GIF89a......'))).toBeNull()
    expect(detectImageMime(Buffer.alloc(2, 0xff))).toBeNull()
    expect(detectImageMime(Buffer.alloc(0))).toBeNull()
  })
})

describe('GET /api/settings/arena', () => {
  it('devolve nome, cidade, o id da logo (não mais a foto da quadra) e as cores do painel', async () => {
    db.tenant.findUnique.mockResolvedValue({
      name: 'Arena Demonstração', weatherCity: 'Tubarão - SC', brandPrimary: '#0055FF', brandSecondary: null, brandTertiary: null,
    })
    db.tenantLogo.findUnique.mockResolvedValue({ id: 'logo1' })
    const app = await buildApp()
    const res = await app.inject({ method: 'GET', url: '/api/settings/arena' })
    expect(res.json()).toEqual({
      name: 'Arena Demonstração',
      city: 'Tubarão - SC',
      logoId: 'logo1',
      brand: { primary: '#0055FF', secondary: null, tertiary: null },
    })
    expect(db.tenantLogo.findUnique).toHaveBeenCalledWith({ where: { tenantId: 't1' }, select: { id: true } })
    await app.close()
  })

  it('sem logo cadastrada, logoId é null', async () => {
    db.tenant.findUnique.mockResolvedValue({ name: 'Arena', weatherCity: null })
    db.tenantLogo.findUnique.mockResolvedValue(null)
    const app = await buildApp()
    expect((await app.inject({ method: 'GET', url: '/api/settings/arena' })).json().logoId).toBeNull()
    await app.close()
  })
})

describe('PUT /api/settings/logo', () => {
  it('troca a logo da própria arena numa transação e devolve o id novo', async () => {
    const app = await buildApp()
    const res = await app.inject({ method: 'PUT', url: '/api/settings/logo', payload: { data: b64(PNG) } })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ logoId: 'logo-novo' })
    expect(db.$transaction).toHaveBeenCalledTimes(1)
    expect(db.tenantLogo.deleteMany).toHaveBeenCalledWith({ where: { tenantId: 't1' } })
    const created = db.tenantLogo.create.mock.calls[0][0].data
    expect(created).toMatchObject({ tenantId: 't1', mimeType: 'image/png', size: PNG.length })
    expect(Buffer.isBuffer(created.data)).toBe(true)
    await app.close()
  })

  it('aceita data URL e deduz o tipo pelos bytes, ignorando o que o cliente diz', async () => {
    const app = await buildApp()
    const res = await app.inject({ method: 'PUT', url: '/api/settings/logo', payload: { data: `data:image/png;base64,${b64(JPEG)}`, mimeType: 'image/png' } })
    expect(res.statusCode).toBe(200)
    expect(db.tenantLogo.create.mock.calls[0][0].data.mimeType).toBe('image/jpeg')
    await app.close()
  })

  it.each([
    ['SVG', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')],
    ['texto qualquer', Buffer.from('não sou uma imagem')],
    ['arquivo acima de 2 MB', Buffer.concat([PNG, Buffer.alloc(MAX_LOGO_BYTES, 3)])],
  ])('recusa %s com 400 e não grava nada', async (_l, file) => {
    const app = await buildApp()
    const res = await app.inject({ method: 'PUT', url: '/api/settings/logo', payload: { data: b64(file) } })
    expect(res.statusCode).toBe(400)
    expect(db.$transaction).not.toHaveBeenCalled()
    await app.close()
  })

  it('recusa corpo sem data e data vazia', async () => {
    const app = await buildApp()
    expect((await app.inject({ method: 'PUT', url: '/api/settings/logo', payload: {} })).statusCode).toBe(400)
    expect((await app.inject({ method: 'PUT', url: '/api/settings/logo', payload: { data: '' } })).statusCode).toBe(400)
    expect(db.tenantLogo.create).not.toHaveBeenCalled()
    await app.close()
  })

  it('operador não troca nem remove a logo (só ADMIN)', async () => {
    auth.role = 'OPERATOR'
    const app = await buildApp()
    expect((await app.inject({ method: 'PUT', url: '/api/settings/logo', payload: { data: b64(PNG) } })).statusCode).toBe(403)
    expect((await app.inject({ method: 'DELETE', url: '/api/settings/logo' })).statusCode).toBe(403)
    expect(db.tenantLogo.create).not.toHaveBeenCalled()
    expect(db.tenantLogo.deleteMany).not.toHaveBeenCalled()
    await app.close()
  })
})

describe('DELETE /api/settings/logo', () => {
  it('remove só a logo da própria arena e responde 204', async () => {
    const app = await buildApp()
    const res = await app.inject({ method: 'DELETE', url: '/api/settings/logo' })
    expect(res.statusCode).toBe(204)
    expect(db.tenantLogo.deleteMany).toHaveBeenCalledWith({ where: { tenantId: 't1' } })
    await app.close()
  })
})

describe('getLogoRaw (rota pública)', () => {
  it('busca só mimeType e bytes pelo id', async () => {
    db.tenantLogo.findUnique.mockResolvedValue({ mimeType: 'image/png', data: PNG })
    expect(await getLogoRaw('x')).toEqual({ mimeType: 'image/png', data: PNG })
    expect(db.tenantLogo.findUnique).toHaveBeenCalledWith({ where: { id: 'x' }, select: { mimeType: true, data: true } })
  })
})
