import path from 'node:path'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { unzipSync } from 'fflate'
import { prisma } from '../shared/config/database'
import { env } from '../shared/config/env'
import { jwtConfig } from '../shared/config/jwt'
import { getTenantId } from '../shared/config/tenant-context'
import { getOrCreateLandingPage, getLandingPageForAdmin, PUBLIC_SITE_PREVIEW_PATH } from './landing-page.service'

// Importação de um site estático pronto (feito em outra ferramenta) para ser a
// página pública /site/:slug no lugar da página montada pelo editor. Os
// arquivos ficam no banco (LandingSiteFile) e são servidos por
// landing-site-files.routes.ts DENTRO de um iframe isolado: HTML de terceiros
// nunca roda com acesso ao app (CSP `sandbox` em toda resposta).

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024 // o .zip enviado
export const MAX_TOTAL_BYTES = 25 * 1024 * 1024 // soma dos arquivos já descompactados
export const MAX_FILE_BYTES = 8 * 1024 * 1024
export const MAX_FILES = 300
const MAX_PATH_LENGTH = 200
const MAX_IGNORED_REPORTED = 20

const HTML_MIME = 'text/html; charset=utf-8'

const MIME_BY_EXT: Record<string, string> = {
  html: HTML_MIME,
  htm: HTML_MIME,
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  xml: 'application/xml; charset=utf-8',
  webmanifest: 'application/manifest+json',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  ico: 'image/x-icon',
  woff: 'font/woff',
  woff2: 'font/woff2',
  ttf: 'font/ttf',
  otf: 'font/otf',
  mp4: 'video/mp4',
  webm: 'video/webm',
}

function badRequest(message: string) {
  return Object.assign(new Error(message), { statusCode: 400 })
}

function currentTenantId(): string {
  const tenantId = getTenantId()
  if (!tenantId) throw Object.assign(new Error('Contexto de arena ausente'), { statusCode: 403 })
  return tenantId
}

function extOf(p: string): string {
  const base = p.slice(p.lastIndexOf('/') + 1)
  const dot = base.lastIndexOf('.')
  return dot <= 0 ? '' : base.slice(dot + 1).toLowerCase()
}

export function mimeFor(p: string): string | null {
  return MIME_BY_EXT[extOf(p)] ?? null
}

function formatMb(bytes: number): string {
  return `${Math.round(bytes / 1024 / 1024)} MB`
}

// ── Leitura do upload ──────────────────────────────────────────────────────────

export interface SiteFile { path: string; mimeType: string; data: Uint8Array }
export interface IgnoredFile { path: string; reason: string }
export interface ParsedSite { entry: string; files: SiteFile[]; totalBytes: number; ignored: IgnoredFile[] }

/** Normaliza o nome de uma entrada do ZIP. `null` = diretório/vazio. Lança 400 se o
 * caminho tenta sair da raiz (`..`, caminho absoluto) — sinal de ZIP malicioso ou quebrado. */
function cleanZipPath(raw: string): string | null {
  const p = raw.replace(/\\/g, '/')
  if (p.endsWith('/')) return null
  if (p.includes('\0') || p.startsWith('/') || /^[a-zA-Z]:/.test(p)) throw badRequest(`O ZIP contém um caminho inválido: "${raw}"`)
  const segments = p.split('/').filter((s) => s !== '' && s !== '.')
  if (segments.some((s) => s === '..')) throw badRequest(`O ZIP contém um caminho inválido: "${raw}"`)
  return segments.length > 0 ? segments.join('/') : null
}

/** Lixo de sistema/ferramentas que nunca deve ir ao ar (e pode vazar segredo, ex.: .env) — descartado em silêncio. */
function isSilentlySkipped(p: string): boolean {
  const segments = p.split('/')
  return segments.some((s) => s.startsWith('.') || s === '__MACOSX' || s === 'node_modules' || s === 'Thumbs.db' || s === 'desktop.ini')
}

/** Motivo pelo qual um arquivo não é importado (aparece no resumo para o admin); `null` = pode importar. */
function ignoreReason(p: string): string | null {
  if (p.length > MAX_PATH_LENGTH) return 'caminho longo demais'
  // eslint-disable-next-line no-control-regex -- recusa de propósito nomes com caracteres de controle
  if (/[?#\u0000-\u001f]/.test(p)) return 'nome de arquivo inválido'
  if (!mimeFor(p)) return extOf(p) ? `tipo não suportado (.${extOf(p)})` : 'arquivo sem extensão'
  return null
}

/** Zips feitos a partir de uma pasta costumam ter tudo dentro de `meu-site/`: sobe um nível enquanto não houver arquivo na raiz. */
function stripCommonRoot(files: SiteFile[]): SiteFile[] {
  let current = files
  for (let i = 0; i < 3 && current.length > 0; i++) {
    if (current.some((f) => !f.path.includes('/'))) break
    const first = current[0].path.split('/')[0]
    if (!current.every((f) => f.path.startsWith(`${first}/`))) break
    current = current.map((f) => ({ ...f, path: f.path.slice(first.length + 1) }))
  }
  return current
}

function findEntry(files: SiteFile[]): string | null {
  const root = files.filter((f) => !f.path.includes('/'))
  const index = root.find((f) => /^index\.html?$/i.test(f.path))
  if (index) return index.path
  const htmls = root.filter((f) => /\.html?$/i.test(f.path))
  return htmls.length === 1 ? htmls[0].path : null
}

function looksLikeZip(buffer: Buffer): boolean {
  return buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && (buffer[2] === 0x03 || buffer[2] === 0x05)
}

/**
 * Lê o arquivo enviado (.zip ou um único .html) e devolve os arquivos prontos para gravar.
 * Os limites são conferidos com os tamanhos DECLARADOS no ZIP antes de descompactar (fflate só aloca o
 * tamanho declarado, então um ZIP que mente sobre o tamanho vira arquivo truncado, nunca estouro de memória).
 */
export function parseSiteUpload(filename: string, buffer: Buffer): ParsedSite {
  if (buffer.length === 0) throw badRequest('Arquivo vazio')
  if (buffer.length > MAX_UPLOAD_BYTES) throw badRequest(`Arquivo muito grande (máximo ${formatMb(MAX_UPLOAD_BYTES)})`)

  if (!looksLikeZip(buffer)) {
    if (!/\.html?$/i.test(filename)) throw badRequest('Envie um arquivo .zip (site completo) ou um .html (página única)')
    return { entry: 'index.html', files: [{ path: 'index.html', mimeType: HTML_MIME, data: buffer }], totalBytes: buffer.length, ignored: [] }
  }

  const ignored: IgnoredFile[] = []
  const pathByName = new Map<string, string>()
  let declaredTotal = 0
  let count = 0

  let raw: Record<string, Uint8Array>
  try {
    raw = unzipSync(new Uint8Array(buffer), {
      filter: (info) => {
        const cleaned = cleanZipPath(info.name)
        if (cleaned === null || isSilentlySkipped(cleaned)) return false
        const reason = ignoreReason(cleaned)
        if (reason) { ignored.push({ path: cleaned, reason }); return false }
        if (info.originalSize > MAX_FILE_BYTES) throw badRequest(`O arquivo "${cleaned}" é grande demais (máximo ${formatMb(MAX_FILE_BYTES)} por arquivo)`)
        declaredTotal += info.originalSize
        count += 1
        if (count > MAX_FILES) throw badRequest(`O ZIP tem arquivos demais (máximo ${MAX_FILES})`)
        if (declaredTotal > MAX_TOTAL_BYTES) throw badRequest(`O site descompactado passa de ${formatMb(MAX_TOTAL_BYTES)}`)
        pathByName.set(info.name, cleaned)
        return true
      },
    })
  } catch (err) {
    if ((err as { statusCode?: number }).statusCode) throw err
    throw badRequest('ZIP inválido, corrompido ou com compressão não suportada')
  }

  const byPath = new Map<string, SiteFile>()
  let totalBytes = 0
  for (const [name, data] of Object.entries(raw)) {
    const p = pathByName.get(name)
    if (!p) continue
    byPath.set(p, { path: p, mimeType: mimeFor(p) as string, data })
  }
  const files = stripCommonRoot([...byPath.values()])
  for (const f of files) totalBytes += f.data.length

  if (files.length === 0) throw badRequest('O ZIP não tem nenhum arquivo de site válido (HTML, CSS, JS, imagens ou fontes)')
  const entry = findEntry(files)
  if (!entry) throw badRequest('Não encontrei o index.html. Coloque o index.html na raiz do ZIP (ou dentro de uma única pasta).')
  if (totalBytes > MAX_TOTAL_BYTES) throw badRequest(`O site descompactado passa de ${formatMb(MAX_TOTAL_BYTES)}`)

  return { entry, files, totalBytes, ignored }
}

// ── Gravação ───────────────────────────────────────────────────────────────────

export async function importSite(filename: string, buffer: Buffer) {
  const tenantId = currentTenantId()
  const parsed = parseSiteUpload(filename, buffer)
  const landingPage = await getOrCreateLandingPage(tenantId)

  // Troca atômica: ou o site novo entra inteiro, ou o anterior continua no ar.
  await prisma.$transaction([
    prisma.landingSiteFile.deleteMany({ where: { landingPageId: landingPage.id } }),
    prisma.landingSiteFile.createMany({
      data: parsed.files.map((f) => ({
        tenantId,
        landingPageId: landingPage.id,
        path: f.path,
        mimeType: f.mimeType,
        size: f.data.length,
        data: Buffer.from(f.data),
      })),
    }),
    prisma.landingPage.update({
      where: { tenantId },
      data: { mode: 'IMPORTED', importedEntry: parsed.entry, importedName: filename.slice(0, 200), importedAt: new Date() },
    }),
  ])

  return {
    fileCount: parsed.files.length,
    totalBytes: parsed.totalBytes,
    entry: parsed.entry,
    ignored: parsed.ignored.slice(0, MAX_IGNORED_REPORTED),
    ignoredCount: parsed.ignored.length,
  }
}

/** Troca o que /site/:slug exibe, sem apagar nenhum dos dois conteúdos. */
export async function setLandingMode(mode: 'BUILDER' | 'IMPORTED') {
  const tenantId = currentTenantId()
  const landingPage = await getOrCreateLandingPage(tenantId)
  if (mode === 'IMPORTED' && !landingPage.importedEntry) {
    throw badRequest('Importe um site antes de ativá-lo')
  }
  await prisma.landingPage.update({ where: { tenantId }, data: { mode } })
  return getLandingPageForAdmin()
}

export async function removeImportedSite() {
  const tenantId = currentTenantId()
  const landingPage = await getOrCreateLandingPage(tenantId)
  await prisma.$transaction([
    prisma.landingSiteFile.deleteMany({ where: { landingPageId: landingPage.id } }),
    prisma.landingPage.update({
      where: { tenantId },
      data: { mode: 'BUILDER', importedEntry: null, importedName: null, importedAt: null },
    }),
  ])
  return getLandingPageForAdmin()
}

// ── Preview do admin (antes de publicar) ────────────────────────────────────────

const PREVIEW_TTL_SECONDS = 30 * 60

function previewSignature(tenantId: string, exp: number): string {
  return createHmac('sha256', jwtConfig.secret).update(`landing-preview:${tenantId}:${exp}`).digest('base64url')
}

/**
 * O iframe/aba de preview não consegue mandar o header Authorization, então o endereço leva um token curto NO
 * CAMINHO (assim os arquivos relativos do site herdam o token). Só dá leitura dos arquivos da própria arena.
 * Formato `<tenantId>.<expira em s>.<hmac>`: compacto de propósito — o Fastify rejeita parâmetros de rota com
 * mais de 100 caracteres (maxParamLength) e um JWT passaria disso. Não serve como token de acesso à API.
 */
export function signPreviewToken(tenantId: string, now = Date.now()): string {
  const exp = Math.floor(now / 1000) + PREVIEW_TTL_SECONDS
  return `${tenantId}.${exp}.${previewSignature(tenantId, exp)}`
}

export function verifyPreviewToken(token: string, now = Date.now()): string | null {
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [tenantId, expRaw, signature] = parts
  const exp = Number(expRaw)
  if (!tenantId || !Number.isInteger(exp) || exp < now / 1000) return null
  const expected = Buffer.from(previewSignature(tenantId, exp))
  const given = Buffer.from(signature)
  return given.length === expected.length && timingSafeEqual(given, expected) ? tenantId : null
}

export function createPreviewPath(): string {
  return `${PUBLIC_SITE_PREVIEW_PATH}/${signPreviewToken(currentTenantId())}/`
}

// ── Servir os arquivos ──────────────────────────────────────────────────────────

/**
 * Caminho pedido -> caminho do arquivo no site. `null` = pedido inválido (tentativa de sair da raiz).
 * Vazio/"/" vira a página de entrada; terminar em "/" pede o index.html daquela pasta.
 */
export function resolveRequestedPath(raw: string, entry: string): string | null {
  const segments = raw.replace(/\\/g, '/').split('/').filter((s) => s !== '' && s !== '.')
  if (segments.some((s) => s === '..' || s.includes('\0'))) return null
  if (segments.length === 0) return entry
  const joined = segments.join('/')
  return raw.endsWith('/') ? `${joined}/index.html` : joined
}

const ATTR_URL_RE = /(\s(?:src|href|poster|data-src|action)\s*=\s*)(["'])(\/(?!\/)[^"']*)\2/gi
const SRCSET_RE = /(\s(?:srcset|data-srcset)\s*=\s*)(["'])([^"']*)\2/gi
// url("/a b.png") | url('/a.png') | url(/a.png) — com aspas o valor vai até a aspa de fechamento; sem aspas, até espaço ou ")".
const CSS_URL_RE = /url\(\s*(?:"(\/(?!\/)[^"]*)"|'(\/(?!\/)[^']*)'|(\/(?!\/)[^)\s"']*))/gi

/**
 * Sites exportados costumam usar caminhos que começam com "/" (ex.: src="/assets/app.js"), que no nosso endereço
 * apontariam para a raiz da API. Reescreve SÓ os que correspondem a um arquivo do próprio site (links para outras
 * rotas, como /agendamento/..., ficam como estão).
 */
export function rewriteRootRelativeUrls(
  content: string,
  prefix: string,
  kind: 'html' | 'css',
  exists: (sitePath: string) => boolean,
): string {
  const fix = (value: string): string => {
    const pathOnly = value.split(/[?#]/)[0]
    let decoded = pathOnly
    try { decoded = decodeURIComponent(pathOnly) } catch { /* mantém o valor cru */ }
    return exists(decoded.replace(/^\/+/, '')) ? `${prefix}${value.slice(1)}` : value
  }

  let out = content.replace(CSS_URL_RE, (match, dq: string | undefined, sq: string | undefined, bare: string | undefined) => {
    const value = (dq ?? sq ?? bare) as string
    const fixed = fix(value)
    if (fixed === value) return match
    const quote = dq !== undefined ? '"' : sq !== undefined ? "'" : ''
    return `url(${quote}${fixed}${quote}`
  })
  if (kind === 'html') {
    out = out
      .replace(ATTR_URL_RE, (_m, head: string, quote: string, value: string) => `${head}${quote}${fix(value)}${quote}`)
      .replace(SRCSET_RE, (_m, head: string, quote: string, value: string) => {
        const candidates = value.split(',').map((c) => {
          const t = c.trim()
          const [url, ...descriptor] = t.split(/\s+/)
          return url.startsWith('/') && !url.startsWith('//') ? [fix(url), ...descriptor].join(' ') : t
        })
        return `${head}${quote}${candidates.join(', ')}${quote}`
      })
  }
  return out
}

export function getFrameAncestors(): string {
  const origins = new Set<string>(["'self'"])
  const add = (value: string) => { try { origins.add(new URL(value).origin) } catch { /* ignora valor inválido */ } }
  add(env.FRONTEND_URL)
  for (const o of (env.CORS_ORIGINS ?? '').split(',')) if (o.trim()) add(o.trim())
  return [...origins].join(' ')
}

export interface SiteResponse { headers: Record<string, string>; body: Buffer }

/** Monta a resposta HTTP de um arquivo do site importado (puro — sem banco). */
export function buildSiteResponse(
  file: { mimeType: string; data: Uint8Array },
  prefix: string,
  exists: (sitePath: string) => boolean,
): SiteResponse {
  const isHtml = file.mimeType.startsWith('text/html')
  const isCss = file.mimeType.startsWith('text/css')
  const body = isHtml || isCss
    ? Buffer.from(rewriteRootRelativeUrls(Buffer.from(file.data).toString('utf8'), prefix, isHtml ? 'html' : 'css', exists), 'utf8')
    : Buffer.from(file.data)

  return {
    body,
    headers: {
      'Content-Type': file.mimeType,
      // Isolamento do HTML de terceiros: o documento roda numa origem "opaca" (sem acesso a cookies/storage/API do
      // app); scripts, formulários e popups continuam funcionando. frame-ancestors: só o nosso front pode embutir.
      'Content-Security-Policy': `sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads allow-top-navigation-by-user-activation; frame-ancestors ${getFrameAncestors()}`,
      // Documento sandboxed tem origem "null": sem estes dois, helmet/CORS bloqueariam CSS, JS e fontes do próprio site.
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=60',
      'X-Content-Type-Options': 'nosniff',
    },
  }
}

export type SiteTarget = { kind: 'slug'; slug: string } | { kind: 'preview'; token: string }

async function resolveSite(target: SiteTarget): Promise<{ landingPageId: string; entry: string } | null> {
  if (target.kind === 'preview') {
    const tenantId = verifyPreviewToken(target.token)
    if (!tenantId) return null
    const lp = await prisma.landingPage.findUnique({ where: { tenantId }, select: { id: true, importedEntry: true } })
    return lp?.importedEntry ? { landingPageId: lp.id, entry: lp.importedEntry } : null
  }

  const tenant = await prisma.tenant.findUnique({ where: { landingSlug: target.slug }, select: { id: true, active: true } })
  if (!tenant || !tenant.active) return null
  const lp = await prisma.landingPage.findUnique({ where: { tenantId: tenant.id }, select: { id: true, published: true, mode: true, importedEntry: true } })
  if (!lp || !lp.published || lp.mode !== 'IMPORTED' || !lp.importedEntry) return null
  return { landingPageId: lp.id, entry: lp.importedEntry }
}

/** Resolve e monta a resposta de um pedido a /site-files/:slug/* (ou /site-preview/:token/*). `null` = 404. */
export async function loadSiteResponse(target: SiteTarget, requestPath: string, prefix: string): Promise<SiteResponse | null> {
  const site = await resolveSite(target)
  if (!site) return null

  const wanted = resolveRequestedPath(requestPath, site.entry)
  if (wanted === null) return null

  let file = await prisma.landingSiteFile.findUnique({
    where: { landingPageId_path: { landingPageId: site.landingPageId, path: wanted } },
    select: { path: true, mimeType: true, data: true },
  })
  // "/sobre" sem barra e sem extensão: tenta a pasta (sobre/index.html).
  if (!file && !path.extname(wanted)) {
    file = await prisma.landingSiteFile.findUnique({
      where: { landingPageId_path: { landingPageId: site.landingPageId, path: `${wanted}/index.html` } },
      select: { path: true, mimeType: true, data: true },
    })
  }
  if (!file) return null

  // A lista de caminhos só é necessária para reescrever HTML/CSS (consulta leve, sem os bytes).
  let exists: (sitePath: string) => boolean = () => false
  if (file.mimeType.startsWith('text/html') || file.mimeType.startsWith('text/css')) {
    const rows = await prisma.landingSiteFile.findMany({ where: { landingPageId: site.landingPageId }, select: { path: true } })
    const paths = new Set(rows.map((r) => r.path))
    exists = (sitePath) => {
      if (sitePath === '') return paths.has(site.entry)
      if (sitePath.endsWith('/')) return paths.has(`${sitePath}index.html`)
      return paths.has(sitePath)
    }
  }

  return buildSiteResponse(file, prefix, exists)
}
