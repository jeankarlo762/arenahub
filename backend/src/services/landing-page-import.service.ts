import { unzipSync } from 'fflate'
import { prisma } from '../config/database'
import { getTenantId } from '../config/tenant-context'
import { getOrCreateLandingPage, recordLandingPageEvent } from './landing-page.service'

// Projeto feito fora do sistema (.zip de site estático). Os arquivos ficam no
// Postgres como bytea — mesmo motivo das fotos: o deploy não tem disco persistente.
export const MAX_ZIP_BYTES = 15 * 1024 * 1024
export const MAX_FILES = 300
export const MAX_FILE_BYTES = 5 * 1024 * 1024
export const MAX_TOTAL_BYTES = 30 * 1024 * 1024

const MIME_BY_EXT: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  htm: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  xml: 'application/xml; charset=utf-8',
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

function badRequest(message: string, statusCode = 400): Error {
  return Object.assign(new Error(message), { statusCode })
}

function currentTenantId(): string {
  const tenantId = getTenantId()
  if (!tenantId) throw badRequest('Contexto de arena ausente', 403)
  return tenantId
}

function extOf(p: string): string {
  const i = p.lastIndexOf('.')
  return i === -1 ? '' : p.slice(i + 1).toLowerCase()
}

/** Normaliza o caminho de uma entrada do zip. Devolve null para o que deve ser
 * ignorado (pastas, lixo de macOS, arquivos ocultos); lança para caminho perigoso. */
function normalizeEntryPath(raw: string): string | null {
  const p = raw.replace(/\\/g, '/')
  if (p.endsWith('/')) return null
  const parts = p.split('/').filter((s) => s !== '' && s !== '.')
  if (parts.some((s) => s === '..') || p.startsWith('/') || /^[a-zA-Z]:/.test(p)) {
    throw badRequest(`Caminho inválido no zip: ${raw}`)
  }
  if (parts[0] === '__MACOSX' || parts.some((s) => s.startsWith('.'))) return null
  return parts.join('/')
}

export interface ImportedFile { path: string; mimeType: string; data: Buffer }

/** Lê o zip validando tudo ANTES de descompactar (tamanho declarado de cada
 * entrada), para um zip-bomb não estourar a memória. */
export function readProjectZip(zip: Buffer): ImportedFile[] {
  if (zip.length === 0) throw badRequest('Arquivo vazio')
  if (zip.length > MAX_ZIP_BYTES) throw badRequest(`Zip muito grande (máximo ${MAX_ZIP_BYTES / 1024 / 1024} MB)`)

  const paths = new Map<string, string>() // entrada original -> caminho normalizado
  let declaredTotal = 0
  let entryCount = 0
  let raw: Record<string, Uint8Array>
  try {
    raw = unzipSync(new Uint8Array(zip), {
      filter: (file) => {
        const normalized = normalizeEntryPath(file.name)
        if (normalized === null) return false
        entryCount += 1
        if (entryCount > MAX_FILES) throw badRequest(`Projeto com arquivos demais (máximo ${MAX_FILES})`)
        if (file.originalSize > MAX_FILE_BYTES) {
          throw badRequest(`"${normalized}" passa de ${MAX_FILE_BYTES / 1024 / 1024} MB`)
        }
        declaredTotal += file.originalSize
        if (declaredTotal > MAX_TOTAL_BYTES) throw badRequest(`Projeto passa de ${MAX_TOTAL_BYTES / 1024 / 1024} MB descompactado`)
        paths.set(file.name, normalized)
        return true
      },
    })
  } catch (err) {
    if ((err as { statusCode?: number }).statusCode) throw err
    throw badRequest('Não foi possível ler o zip. Confira se o arquivo não está corrompido')
  }

  let files = Object.entries(raw).map(([name, bytes]) => ({ path: paths.get(name) as string, bytes }))

  // Zip feito pela pasta ("meu-site/index.html"): tira a pasta única da raiz.
  if (!files.some((f) => f.path === 'index.html')) {
    const tops = new Set(files.map((f) => f.path.split('/')[0]))
    if (tops.size === 1 && files.every((f) => f.path.includes('/'))) {
      files = files.map((f) => ({ ...f, path: f.path.split('/').slice(1).join('/') }))
    }
  }
  if (!files.some((f) => f.path === 'index.html')) {
    throw badRequest('O zip precisa ter um index.html na raiz do projeto')
  }

  const rejected = new Set<string>()
  const out: ImportedFile[] = []
  for (const f of files) {
    const mimeType = MIME_BY_EXT[extOf(f.path)]
    if (!mimeType) { rejected.add(extOf(f.path) || f.path); continue }
    out.push({ path: f.path, mimeType, data: Buffer.from(f.bytes) })
  }
  if (rejected.size > 0 && out.length === 0) {
    throw badRequest('Nenhum arquivo em formato aceito no zip')
  }
  return out
}

/** CSS: `url(/img/a.png)` aponta para a raiz do domínio e quebraria sob /site/:slug/.
 * Troca por caminho relativo ao próprio arquivo CSS. */
export function rewriteCss(css: string, filePath: string): string {
  const depth = filePath.split('/').length - 1
  const up = '../'.repeat(depth)
  return css.replace(/url\(\s*(['"]?)\/(?!\/)([^)'"]*)\1\s*\)/g, (_m, q: string, rest: string) => `url(${q}${up}${rest}${q})`)
}

/** HTML: `src="/assets/x.js"` / `href="/x.css"` apontam para a raiz do domínio.
 * Remove a barra inicial (passam a ser relativos ao <base>) e injeta o <base>
 * em /site/:slug/. Não mexe em `//cdn...`, `http(s)://`, `#...`. */
export function rewriteHtml(html: string, slug: string): string {
  const rewritten = html.replace(
    /(\s(?:src|href|poster|data-src|action)\s*=\s*)(["'])\/(?!\/)([^"']*)\2/gi,
    (_m, attr: string, q: string, rest: string) => `${attr}${q}${rest || './'}${q}`,
  )
  const base = `<base href="/site/${slug}/">`
  if (/<base\s/i.test(rewritten)) return rewritten
  if (/<head[^>]*>/i.test(rewritten)) return rewritten.replace(/<head([^>]*)>/i, `<head$1>${base}`)
  return `${base}${rewritten}`
}

export async function importProject(zip: Buffer, fileName: string) {
  const tenantId = currentTenantId()
  const files = readProjectZip(zip)
  const landingPage = await getOrCreateLandingPage(tenantId)

  await prisma.$transaction(async (tx) => {
    await tx.landingPageFile.deleteMany({ where: { landingPageId: landingPage.id } })
    await tx.landingPageFile.createMany({
      data: files.map((f) => ({
        landingPageId: landingPage.id,
        path: f.path,
        mimeType: f.mimeType,
        size: f.data.length,
        data: f.data,
      })),
    })
    await tx.landingPage.update({
      where: { id: landingPage.id },
      data: { customMode: true, customFileName: fileName.slice(0, 120), customImportedAt: new Date() },
    })
  }, { timeout: 60_000 })

  return { fileCount: files.length, totalBytes: files.reduce((n, f) => n + f.data.length, 0) }
}

/** Volta para o editor padrão por seções e apaga os arquivos importados. */
export async function removeImportedProject() {
  const tenantId = currentTenantId()
  const landingPage = await getOrCreateLandingPage(tenantId)
  await prisma.$transaction([
    prisma.landingPageFile.deleteMany({ where: { landingPageId: landingPage.id } }),
    prisma.landingPage.update({
      where: { id: landingPage.id },
      data: { customMode: false, customFileName: null, customImportedAt: null },
    }),
  ])
}

export async function getImportSummary(landingPageId: string) {
  const agg = await prisma.landingPageFile.aggregate({
    where: { landingPageId },
    _count: { _all: true },
    _sum: { size: true },
  })
  return { fileCount: agg._count._all, totalBytes: agg._sum.size ?? 0 }
}

/** Rota pública: um arquivo do projeto importado. Só para página publicada de
 * arena ativa em modo importado. `filePath` vazio = index.html. Conta 1 visita
 * quando é a página inicial. */
export async function getPublicProjectFile(slug: string, filePath: string) {
  const tenant = await prisma.tenant.findUnique({
    where: { landingSlug: slug },
    select: { id: true, active: true },
  })
  if (!tenant || !tenant.active) return null
  const page = await prisma.landingPage.findUnique({
    where: { tenantId: tenant.id },
    select: { id: true, published: true, customMode: true },
  })
  if (!page || !page.published || !page.customMode) return null

  let wanted = filePath.replace(/^\/+/, '')
  if (wanted === '' || wanted.endsWith('/')) wanted += 'index.html'
  if (wanted.split('/').includes('..')) return null

  const file = await prisma.landingPageFile.findUnique({
    where: { landingPageId_path: { landingPageId: page.id, path: wanted } },
    select: { mimeType: true, data: true, path: true },
  })
  if (!file) return null

  let body: Buffer = file.data
  if (file.mimeType.startsWith('text/html')) {
    body = Buffer.from(rewriteHtml(file.data.toString('utf-8'), slug), 'utf-8')
    if (file.path === 'index.html') void recordLandingPageEvent(slug, 'VIEW').catch(() => {})
  } else if (file.mimeType.startsWith('text/css')) {
    body = Buffer.from(rewriteCss(file.data.toString('utf-8'), file.path), 'utf-8')
  }
  return { mimeType: file.mimeType, body }
}
