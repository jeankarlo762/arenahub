import { describe, it, expect, vi, beforeEach } from 'vitest'
import Fastify from 'fastify'
import { strToU8, zipSync } from 'fflate'

const db = vi.hoisted(() => ({
  landingPage: { findUnique: vi.fn(), update: vi.fn(), create: vi.fn() },
  landingSiteFile: { deleteMany: vi.fn(), createMany: vi.fn(), aggregate: vi.fn() },
  tenant: { findUnique: vi.fn() },
  $transaction: vi.fn(),
}))
vi.mock('../shared/config/database', () => ({ prisma: db }))
vi.mock('../shared/config/tenant-context', async (importOriginal) => ({ ...(await importOriginal<object>()), getTenantId: () => 't1' }))
vi.mock('../shared/http/auth', () => ({
  authenticate: async (req: { user?: unknown }) => { req.user = { id: 'u1', email: 'a@a.com', role: 'ADMIN', tenantId: 't1' } },
  requireAdmin: async () => {},
  requireTenant: async () => {},
}))
vi.mock('../shared/http/module', () => ({ requireModule: () => async () => {} }))

import { landingPageRoutes } from './landing-page.routes'
import { errorHandler } from '../shared/http/error-handler'
import { MAX_UPLOAD_BYTES } from '../services/landing-site-import.service'

const BOUNDARY = '----arenahubtest'
function multipart(filename: string, content: Buffer, contentType = 'application/octet-stream') {
  const head = Buffer.from(`--${BOUNDARY}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`)
  const tail = Buffer.from(`\r\n--${BOUNDARY}--\r\n`)
  return { payload: Buffer.concat([head, content, tail]), headers: { 'content-type': `multipart/form-data; boundary=${BOUNDARY}` } }
}
const siteZip = () => Buffer.from(zipSync({ 'index.html': strToU8('<h1>oi</h1>'), 'css/app.css': strToU8('a{}') }))

async function buildApp() {
  const app = Fastify()
  app.setErrorHandler(errorHandler)
  await app.register(landingPageRoutes, { prefix: '/api/landing-page' })
  return app
}

beforeEach(() => {
  vi.clearAllMocks()
  db.landingPage.findUnique.mockResolvedValue({ id: 'lp1', tenantId: 't1', importedEntry: null, assets: [], differentialsJson: null, testimonialsJson: null })
  db.tenant.findUnique.mockResolvedValue({ landingSlug: 'arena', bookingSlug: 'arena', name: 'Arena' })
  db.landingSiteFile.aggregate.mockResolvedValue({ _count: { _all: 2 }, _sum: { size: 14 } })
  db.$transaction.mockResolvedValue([])
})

describe('POST /api/landing-page/import', () => {
  it('importa o ZIP: troca os arquivos e liga o modo IMPORTED numa única transação', async () => {
    const app = await buildApp()
    const { payload, headers } = multipart('meu-site.zip', siteZip(), 'application/zip')
    const res = await app.inject({ method: 'POST', url: '/api/landing-page/import', payload, headers })
    expect(res.statusCode).toBe(201)
    expect(res.json()).toMatchObject({ fileCount: 2, entry: 'index.html', ignored: [], ignoredCount: 0 })

    expect(db.$transaction).toHaveBeenCalledTimes(1)
    expect(db.landingSiteFile.deleteMany).toHaveBeenCalledWith({ where: { landingPageId: 'lp1' } })
    const created = db.landingSiteFile.createMany.mock.calls[0][0].data as { tenantId: string; landingPageId: string; path: string; size: number; data: Buffer }[]
    expect(created.map((f) => f.path).sort()).toEqual(['css/app.css', 'index.html'])
    expect(created.every((f) => f.tenantId === 't1' && f.landingPageId === 'lp1' && Buffer.isBuffer(f.data))).toBe(true)
    const update = db.landingPage.update.mock.calls[0][0]
    expect(update.where).toEqual({ tenantId: 't1' })
    expect(update.data).toMatchObject({ mode: 'IMPORTED', importedEntry: 'index.html', importedName: 'meu-site.zip' })
    await app.close()
  })

  it('aceita um .html avulso', async () => {
    const app = await buildApp()
    const { payload, headers } = multipart('pagina.html', Buffer.from('<h1>oi</h1>'), 'text/html')
    const res = await app.inject({ method: 'POST', url: '/api/landing-page/import', payload, headers })
    expect(res.statusCode).toBe(201)
    expect(res.json().fileCount).toBe(1)
    await app.close()
  })

  it('upload acima do limite vira 400 com mensagem clara (não 413/500) e não grava nada', async () => {
    const app = await buildApp()
    const { payload, headers } = multipart('grande.zip', Buffer.alloc(MAX_UPLOAD_BYTES + 1024, 1), 'application/zip')
    const res = await app.inject({ method: 'POST', url: '/api/landing-page/import', payload, headers })
    expect(res.statusCode).toBe(400)
    expect(res.json().message).toMatch(/muito grande/)
    expect(db.$transaction).not.toHaveBeenCalled()
    await app.close()
  })

  it('arquivo que não é ZIP nem HTML, ZIP sem index.html e ZIP corrompido: 400 sem gravar', async () => {
    const app = await buildApp()
    const send = (name: string, content: Buffer) => {
      const m = multipart(name, content)
      return app.inject({ method: 'POST', url: '/api/landing-page/import', payload: m.payload, headers: m.headers })
    }
    expect((await send('doc.pdf', Buffer.from('%PDF-1.4'))).statusCode).toBe(400)
    const semIndex = await send('s.zip', Buffer.from(zipSync({ 'a.css': strToU8('a{}') })))
    expect(semIndex.statusCode).toBe(400)
    expect(semIndex.json().message).toMatch(/index\.html/)
    expect((await send('s.zip', Buffer.concat([siteZip().subarray(0, 30), Buffer.from('lixo')]))).statusCode).toBe(400)
    expect(db.$transaction).not.toHaveBeenCalled()
    await app.close()
  })

  it('requisição que não é multipart: 400', async () => {
    const app = await buildApp()
    const res = await app.inject({ method: 'POST', url: '/api/landing-page/import', payload: { x: 1 } })
    expect(res.statusCode).toBe(400)
    await app.close()
  })
})

describe('modo e remoção', () => {
  it('não deixa ativar o modo IMPORTED sem site importado', async () => {
    const app = await buildApp()
    const res = await app.inject({ method: 'PUT', url: '/api/landing-page/mode', payload: { mode: 'IMPORTED' } })
    expect(res.statusCode).toBe(400)
    expect(res.json().message).toMatch(/Importe um site/)
    expect(db.landingPage.update).not.toHaveBeenCalled()
    await app.close()
  })

  it('volta ao editor sem apagar o site importado', async () => {
    db.landingPage.findUnique.mockResolvedValue({ id: 'lp1', tenantId: 't1', mode: 'IMPORTED', importedEntry: 'index.html', importedName: 'x.zip', importedAt: new Date(), assets: [], differentialsJson: null, testimonialsJson: null })
    const app = await buildApp()
    const res = await app.inject({ method: 'PUT', url: '/api/landing-page/mode', payload: { mode: 'BUILDER' } })
    expect(res.statusCode).toBe(200)
    expect(db.landingPage.update).toHaveBeenCalledWith({ where: { tenantId: 't1' }, data: { mode: 'BUILDER' } })
    expect(db.landingSiteFile.deleteMany).not.toHaveBeenCalled()
    expect(res.json().importedSite).toMatchObject({ entry: 'index.html', fileCount: 2, totalBytes: 14 })
    await app.close()
  })

  it('modo inválido: 400', async () => {
    const app = await buildApp()
    expect((await app.inject({ method: 'PUT', url: '/api/landing-page/mode', payload: { mode: 'OUTRO' } })).statusCode).toBe(400)
    await app.close()
  })

  it('remover apaga os arquivos e volta para o editor', async () => {
    const app = await buildApp()
    const res = await app.inject({ method: 'DELETE', url: '/api/landing-page/import' })
    expect(res.statusCode).toBe(200)
    expect(db.landingSiteFile.deleteMany).toHaveBeenCalledWith({ where: { landingPageId: 'lp1' } })
    expect(db.landingPage.update.mock.calls[0][0].data).toEqual({ mode: 'BUILDER', importedEntry: null, importedName: null, importedAt: null })
    await app.close()
  })

  it('gera um caminho de preview com token curto', async () => {
    const app = await buildApp()
    const res = await app.inject({ method: 'POST', url: '/api/landing-page/import/preview' })
    expect(res.statusCode).toBe(200)
    const path: string = res.json().path
    expect(path).toMatch(/^\/api\/public\/site-preview\/t1\.\d+\.[\w-]+\/$/)
    expect(path.split('/')[4].length).toBeLessThan(100)
    await app.close()
  })
})
