import { describe, it, expect, vi, beforeEach } from 'vitest'
import { strToU8, zipSync } from 'fflate'
import Fastify from 'fastify'
import helmet from '@fastify/helmet'
import cors from '@fastify/cors'
import rateLimit from '@fastify/rate-limit'

const db = vi.hoisted(() => ({
  tenant: { findUnique: vi.fn() },
  landingPage: { findUnique: vi.fn() },
  landingSiteFile: { findUnique: vi.fn(), findMany: vi.fn() },
}))
vi.mock('../shared/config/database', () => ({ prisma: db }))

import {
  parseSiteUpload, resolveRequestedPath, rewriteRootRelativeUrls, buildSiteResponse,
  signPreviewToken, verifyPreviewToken, MAX_FILES, MAX_FILE_BYTES,
} from './landing-site-import.service'
import { landingSiteFilesRoutes } from '../routes/landing-site-files.routes'
import jwt from 'jsonwebtoken'

const html = (body = '<h1>Oi</h1>') => strToU8(`<!doctype html><html><head><title>t</title></head><body>${body}</body></html>`)
const zip = (files: Record<string, Uint8Array | string>) =>
  Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === 'string' ? strToU8(v) : v]))))
const statusOf = (fn: () => unknown) => { try { fn() } catch (e) { return (e as { statusCode?: number }).statusCode } return undefined }
const messageOf = (fn: () => unknown) => { try { fn() } catch (e) { return (e as Error).message } return '' }

describe('parseSiteUpload — ZIP', () => {
  it('lê um site com index.html na raiz e devolve tipos MIME corretos', () => {
    const r = parseSiteUpload('site.zip', zip({ 'index.html': html(), 'css/app.css': 'body{}', 'js/app.js': 'x=1', 'img/a.png': new Uint8Array([1, 2, 3]) }))
    expect(r.entry).toBe('index.html')
    expect(r.files.map((f) => f.path).sort()).toEqual(['css/app.css', 'img/a.png', 'index.html', 'js/app.js'])
    expect(r.files.find((f) => f.path === 'css/app.css')?.mimeType).toBe('text/css; charset=utf-8')
    expect(r.files.find((f) => f.path === 'img/a.png')?.mimeType).toBe('image/png')
  })

  it('sobe um nível quando tudo está dentro de uma única pasta', () => {
    const r = parseSiteUpload('site.zip', zip({ 'meu-site/index.html': html(), 'meu-site/css/app.css': 'a{}' }))
    expect(r.files.map((f) => f.path).sort()).toEqual(['css/app.css', 'index.html'])
  })

  it('descarta em silêncio arquivos ocultos, .git, __MACOSX e node_modules (e nunca importa .env)', () => {
    const r = parseSiteUpload('site.zip', zip({
      'index.html': html(), '.env': 'SEGREDO=1', '.git/HEAD': 'ref', '__MACOSX/._index.html': 'x', '.DS_Store': 'x', 'node_modules/x/index.js': 'x',
    }))
    expect(r.files.map((f) => f.path)).toEqual(['index.html'])
    expect(r.ignored).toEqual([])
  })

  it('informa os arquivos de tipo não suportado em vez de falhar', () => {
    const r = parseSiteUpload('site.zip', zip({ 'index.html': html(), 'leia.exe': 'MZ', 'sem-extensao': 'x', 'php/a.php': '<?php' }))
    expect(r.files.map((f) => f.path)).toEqual(['index.html'])
    expect(r.ignored.map((i) => i.path).sort()).toEqual(['leia.exe', 'php/a.php', 'sem-extensao'])
  })

  it('rejeita caminho que tenta sair da raiz (zip slip) e caminho absoluto', () => {
    expect(statusOf(() => parseSiteUpload('s.zip', zip({ 'index.html': html(), '../fora.html': 'x' })))).toBe(400)
    expect(messageOf(() => parseSiteUpload('s.zip', zip({ 'index.html': html(), 'a/../../fora.js': 'x' })))).toMatch(/caminho inválido/)
    expect(statusOf(() => parseSiteUpload('s.zip', zip({ 'index.html': html(), '/etc/passwd.txt': 'x' })))).toBe(400)
  })

  it('exige um index.html na raiz — ou um único html', () => {
    expect(messageOf(() => parseSiteUpload('s.zip', zip({ 'css/app.css': 'a{}' })))).toMatch(/index\.html/)
    expect(messageOf(() => parseSiteUpload('s.zip', zip({ 'a.html': html(), 'b.html': html() })))).toMatch(/index\.html/)
    expect(parseSiteUpload('s.zip', zip({ 'pagina.html': html() })).entry).toBe('pagina.html')
    expect(parseSiteUpload('s.zip', zip({ 'Index.HTML': html() })).entry).toBe('Index.HTML')
  })

  it('recusa arquivo grande demais pelo tamanho declarado, sem descompactar', () => {
    const big = new Uint8Array(MAX_FILE_BYTES + 1) // zeros: comprime para poucos KB
    expect(messageOf(() => parseSiteUpload('s.zip', zip({ 'index.html': html(), 'video.mp4': big })))).toMatch(/grande demais/)
  })

  it('recusa site cuja soma descompactada passa do limite (zip bomb)', () => {
    const chunk = new Uint8Array(7 * 1024 * 1024)
    const files: Record<string, Uint8Array> = { 'index.html': html() }
    for (let i = 0; i < 4; i++) files[`img/${i}.png`] = chunk // 28 MB descompactados, poucos KB no ZIP
    const upload = zip(files)
    expect(upload.length).toBeLessThan(1024 * 1024)
    expect(messageOf(() => parseSiteUpload('s.zip', upload))).toMatch(/passa de/)
  })

  it('recusa ZIP com arquivos demais', () => {
    const files: Record<string, string | Uint8Array> = { 'index.html': html() }
    for (let i = 0; i < MAX_FILES + 1; i++) files[`a/${i}.txt`] = 'x'
    expect(messageOf(() => parseSiteUpload('s.zip', zip(files)))).toMatch(/arquivos demais/)
  })

  it('ZIP que mente sobre o tamanho vira arquivo truncado, nunca estouro de memória', () => {
    const buf = zip({ 'index.html': html(), 'img/a.png': new Uint8Array(5 * 1024 * 1024) })
    const forged = Buffer.from(buf)
    for (let i = 0; i < forged.length - 30; i++) {
      const sig = forged.readUInt32LE(i)
      if (sig === 0x02014b50 && forged.readUInt32LE(i + 24) === 5 * 1024 * 1024) forged.writeUInt32LE(100, i + 24)
      if (sig === 0x04034b50 && forged.readUInt32LE(i + 22) === 5 * 1024 * 1024) forged.writeUInt32LE(100, i + 22)
    }
    const r = parseSiteUpload('s.zip', forged)
    expect(r.files.find((f) => f.path === 'img/a.png')?.data.length).toBeLessThanOrEqual(100)
  })

  it('rejeita ZIP corrompido com mensagem amigável', () => {
    const good = zip({ 'index.html': html(), 'a.css': 'a{}' })
    const corrupted = Buffer.concat([good.subarray(0, 40), Buffer.from('lixo-lixo-lixo')])
    expect(statusOf(() => parseSiteUpload('s.zip', corrupted))).toBe(400)
  })
})

describe('parseSiteUpload — HTML avulso e entradas inválidas', () => {
  it('aceita um único .html como página de entrada', () => {
    const r = parseSiteUpload('minha-pagina.html', Buffer.from(html()))
    expect(r.entry).toBe('index.html')
    expect(r.files).toHaveLength(1)
  })
  it('recusa arquivo vazio e tipos que não são .zip/.html', () => {
    expect(messageOf(() => parseSiteUpload('a.zip', Buffer.alloc(0)))).toMatch(/vazio/)
    expect(messageOf(() => parseSiteUpload('a.pdf', Buffer.from('%PDF-1.4')))).toMatch(/\.zip.*\.html/)
  })
})

describe('resolveRequestedPath', () => {
  it('raiz vira a entrada; barra final pede o index da pasta', () => {
    expect(resolveRequestedPath('', 'index.html')).toBe('index.html')
    expect(resolveRequestedPath('/', 'home.html')).toBe('home.html')
    expect(resolveRequestedPath('css/app.css', 'index.html')).toBe('css/app.css')
    expect(resolveRequestedPath('sobre/', 'index.html')).toBe('sobre/index.html')
  })
  it('bloqueia tentativa de sair da raiz', () => {
    expect(resolveRequestedPath('../x', 'index.html')).toBeNull()
    expect(resolveRequestedPath('a/../../x', 'index.html')).toBeNull()
    expect(resolveRequestedPath('a/..\\x', 'index.html')).toBeNull()
  })
})

describe('rewriteRootRelativeUrls', () => {
  const prefix = '/api/public/site-files/arena/'
  const existing = new Set(['assets/app.js', 'assets/app.css', 'img/hero.png', 'img/hero@2x.png', 'index.html', 'fonts/a.woff2'])
  const exists = (p: string) => (p === '' ? existing.has('index.html') : existing.has(p))

  it('reescreve src/href/poster para arquivos do site e preserva consulta e âncora', () => {
    const out = rewriteRootRelativeUrls(
      '<link href="/assets/app.css?v=3"><script src=\'/assets/app.js\'></script><img src="/img/hero.png#x"><a href="/">home</a>',
      prefix, 'html', exists,
    )
    expect(out).toContain(`href="${prefix}assets/app.css?v=3"`)
    expect(out).toContain(`src='${prefix}assets/app.js'`)
    expect(out).toContain(`src="${prefix}img/hero.png#x"`)
    expect(out).toContain(`<a href="${prefix}">home</a>`)
  })

  it('não mexe em links que não são arquivos do site, nem em URLs absolutas ou relativas', () => {
    const src = '<a href="/agendamento/arena">r</a><a href="//cdn.x.com/a.js">c</a><img src="https://x.com/a.png"><img src="img/hero.png"><a href="#topo">t</a>'
    expect(rewriteRootRelativeUrls(src, prefix, 'html', exists)).toBe(src)
  })

  it('reescreve srcset e url() de CSS inline e de arquivos .css', () => {
    const html = rewriteRootRelativeUrls('<img srcset="/img/hero.png 1x, /img/hero@2x.png 2x, /nao/existe.png 3x"><div style="background:url(/img/hero.png)">', prefix, 'html', exists)
    expect(html).toContain(`srcset="${prefix}img/hero.png 1x, ${prefix}img/hero@2x.png 2x, /nao/existe.png 3x"`)
    expect(html).toContain(`url(${prefix}img/hero.png)`)
    const css = rewriteRootRelativeUrls('@font-face{src:url("/fonts/a.woff2")} .x{background:url( /img/hero.png )} .y{background:url(/outro.png)}', prefix, 'css', exists)
    expect(css).toContain(`url("${prefix}fonts/a.woff2")`)
    expect(css).toContain(`url(${prefix}img/hero.png )`)
    expect(css).toContain('url(/outro.png)')
  })

  it('não interpreta "$" do prefixo ou do conteúdo como padrão de substituição', () => {
    const out = rewriteRootRelativeUrls('<img src="/img/hero.png">', '/api/$&/x/', 'html', exists)
    expect(out).toBe('<img src="/api/$&/x/img/hero.png">')
  })
})

describe('buildSiteResponse', () => {
  it('isola o documento (CSP sandbox) e libera o recurso para a origem opaca', () => {
    const r = buildSiteResponse({ mimeType: 'text/html; charset=utf-8', data: html() }, '/p/', () => false)
    const csp = r.headers['Content-Security-Policy']
    expect(csp).toMatch(/^sandbox /)
    expect(csp).toContain('allow-scripts')
    expect(csp).not.toContain('allow-same-origin')
    expect(csp).toContain('frame-ancestors')
    expect(r.headers['Cross-Origin-Resource-Policy']).toBe('cross-origin')
    expect(r.headers['Access-Control-Allow-Origin']).toBe('*')
  })
  it('entrega binários sem tocar nos bytes', () => {
    const png = new Uint8Array([137, 80, 78, 71, 0, 255, 254])
    const r = buildSiteResponse({ mimeType: 'image/png', data: png }, '/p/', () => true)
    expect([...r.body]).toEqual([...png])
  })
})

describe('token de preview', () => {
  it('vai e volta com o tenant e cabe no limite de 100 caracteres de parâmetro de rota do Fastify', () => {
    const token = signPreviewToken('cm0abcdefghijklmnopqrstuv')
    expect(verifyPreviewToken(token)).toBe('cm0abcdefghijklmnopqrstuv')
    expect(token.length).toBeLessThan(100)
  })
  it('expira em 30 minutos', () => {
    const t0 = Date.now()
    const token = signPreviewToken('t1', t0)
    expect(verifyPreviewToken(token, t0 + 29 * 60 * 1000)).toBe('t1')
    expect(verifyPreviewToken(token, t0 + 31 * 60 * 1000)).toBeNull()
  })
  it('rejeita lixo, adulteração de tenant/validade e token de acesso (JWT)', () => {
    const secret = process.env.JWT_SECRET as string
    const [tenant, exp, sig] = signPreviewToken('t1').split('.')
    expect(verifyPreviewToken('abc')).toBeNull()
    expect(verifyPreviewToken(`t2.${exp}.${sig}`)).toBeNull() // trocar o tenant
    expect(verifyPreviewToken(`${tenant}.${Number(exp) + 99999}.${sig}`)).toBeNull() // esticar a validade
    expect(verifyPreviewToken(`${tenant}.${exp}.`)).toBeNull()
    expect(verifyPreviewToken(jwt.sign({ sub: 'u1', email: 'a@a.com', role: 'ADMIN' }, secret))).toBeNull()
  })
})

// ── Rotas públicas, com helmet/cors/rate-limit como no servidor real ─────────────

const SITE: Record<string, { mimeType: string; data: Buffer }> = {
  'index.html': { mimeType: 'text/html; charset=utf-8', data: Buffer.from('<link rel="stylesheet" href="/css/app.css"><img src="foto 1.png"><a href="/agendamento/arena">r</a><h1>Olá</h1>') },
  'css/app.css': { mimeType: 'text/css; charset=utf-8', data: Buffer.from('body{background:url(/img/bg.png)}') },
  'img/bg.png': { mimeType: 'image/png', data: Buffer.from([1, 2, 3]) },
  'foto 1.png': { mimeType: 'image/png', data: Buffer.from([9, 9]) },
  'sobre/index.html': { mimeType: 'text/html; charset=utf-8', data: Buffer.from('<p>sobre</p>') },
}

function mockDb(opts: { published?: boolean; mode?: string; active?: boolean } = {}) {
  const { published = true, mode = 'IMPORTED', active = true } = opts
  db.tenant.findUnique.mockImplementation(async ({ where }: { where: { landingSlug?: string } }) =>
    where.landingSlug === 'arena' ? { id: 't1', active } : null)
  db.landingPage.findUnique.mockImplementation(async () => ({ id: 'lp1', published, mode, importedEntry: 'index.html' }))
  db.landingSiteFile.findUnique.mockImplementation(async ({ where }: { where: { landingPageId_path: { landingPageId: string; path: string } } }) => {
    const f = SITE[where.landingPageId_path.path]
    return f ? { path: where.landingPageId_path.path, ...f } : null
  })
  db.landingSiteFile.findMany.mockImplementation(async () => Object.keys(SITE).map((path) => ({ path })))
}

async function buildApp() {
  const app = Fastify()
  await app.register(helmet, { contentSecurityPolicy: false })
  await app.register(rateLimit, { global: true, max: 300, timeWindow: '1 minute' })
  await app.register(cors, { origin: ['http://localhost:5173'] })
  await app.register(async (scope) => { await landingSiteFilesRoutes(scope) }, { prefix: '/api/public' })
  return app
}

describe('GET /api/public/site-files/:slug/*', () => {
  beforeEach(() => { vi.clearAllMocks(); mockDb() })

  it('serve a página de entrada, reescreve só o que é arquivo do site e libera o iframe', async () => {
    const app = await buildApp()
    const res = await app.inject({ method: 'GET', url: '/api/public/site-files/arena/' })
    expect(res.statusCode).toBe(200)
    expect(res.headers['content-type']).toBe('text/html; charset=utf-8')
    expect(res.body).toContain('href="/api/public/site-files/arena/css/app.css"')
    expect(res.body).toContain('href="/agendamento/arena"') // rota do app: intocada
    expect(res.body).toContain('src="foto 1.png"') // relativo: intocado
    expect(res.headers['x-frame-options']).toBeUndefined()
    expect(String(res.headers['content-security-policy'])).toMatch(/^sandbox .*frame-ancestors 'self' http:\/\/localhost:5173/)
    expect(res.headers['cross-origin-resource-policy']).toBe('cross-origin')
    expect(res.headers['access-control-allow-origin']).toBe('*')
    await app.close()
  })

  it('serve CSS (reescrito) e binário, decodifica %20 e usa o index da pasta', async () => {
    const app = await buildApp()
    const css = await app.inject({ method: 'GET', url: '/api/public/site-files/arena/css/app.css' })
    expect(css.body).toBe('body{background:url(/api/public/site-files/arena/img/bg.png)}')
    const png = await app.inject({ method: 'GET', url: '/api/public/site-files/arena/foto%201.png' })
    expect(png.statusCode).toBe(200)
    expect([...png.rawPayload]).toEqual([9, 9])
    const dir = await app.inject({ method: 'GET', url: '/api/public/site-files/arena/sobre' })
    expect(dir.body).toBe('<p>sobre</p>')
    await app.close()
  })

  it('sem a barra final redireciona (os caminhos relativos do site dependem dela)', async () => {
    const app = await buildApp()
    const res = await app.inject({ method: 'GET', url: '/api/public/site-files/arena?x=1' })
    expect(res.statusCode).toBe(302)
    expect(res.headers.location).toBe('/api/public/site-files/arena/?x=1')
    await app.close()
  })

  it('404 para arquivo inexistente, tentativa de sair da raiz, slug desconhecido, página não publicada, modo editor ou arena inativa', async () => {
    const app = await buildApp()
    const get = (url: string) => app.inject({ method: 'GET', url })
    expect((await get('/api/public/site-files/arena/nao-existe.js')).statusCode).toBe(404)
    expect((await get('/api/public/site-files/arena/..%2F..%2Fetc%2Fpasswd')).statusCode).toBe(404)
    expect((await get('/api/public/site-files/outra/')).statusCode).toBe(404)
    mockDb({ published: false })
    expect((await get('/api/public/site-files/arena/')).statusCode).toBe(404)
    mockDb({ mode: 'BUILDER' })
    expect((await get('/api/public/site-files/arena/')).statusCode).toBe(404)
    mockDb({ active: false })
    expect((await get('/api/public/site-files/arena/')).statusCode).toBe(404)
    await app.close()
  })

  it('preview por token funciona mesmo sem publicar e usa o token no prefixo dos arquivos', async () => {
    mockDb({ published: false, mode: 'BUILDER' })
    db.landingPage.findUnique.mockImplementation(async () => ({ id: 'lp1', importedEntry: 'index.html' }))
    const app = await buildApp()
    const token = signPreviewToken('t1')
    const res = await app.inject({ method: 'GET', url: `/api/public/site-preview/${token}/` })
    expect(res.statusCode).toBe(200)
    expect(res.body).toContain(`href="/api/public/site-preview/${token}/css/app.css"`)
    expect((await app.inject({ method: 'GET', url: '/api/public/site-preview/token-invalido/' })).statusCode).toBe(404)
    await app.close()
  })
})
