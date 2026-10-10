// Servidor de produção do frontend (substitui `serve -s dist`).
//
// Continua sendo um SPA estático pra tudo — a única diferença é a rota
// pública /site/:slug: antes de devolver o index.html, busca a arena no
// backend (server-to-server, sem CORS envolvido) e injeta title/description/
// Open Graph/Twitter Card específicos dela, porque crawlers que não rodam JS
// (WhatsApp, Instagram, Google, Facebook) só leem o HTML estático — o React
// nunca chega a montar pra eles. Ver frontend/src/pages/PublicLanding/index.tsx
// (useLandingMetaTags) pro equivalente client-side, que resolve a aba do
// navegador mas não o preview de link.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import handler from 'serve-handler'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DIST_DIR = path.join(__dirname, 'dist')
const INDEX_HTML_PATH = path.join(DIST_DIR, 'index.html')
const PORT = process.env.PORT || 3000
const API_URL = process.env.API_URL || process.env.VITE_API_URL || 'http://localhost:3001'
const SITE_URL = process.env.SITE_URL || 'https://arenahub.grupomksistemas.com.br'
const DEFAULT_OG_IMAGE = `${SITE_URL}/og-image.png`
const META_CACHE_CONTROL = 'public, max-age=60, s-maxage=300, stale-while-revalidate=600'

const baseHtml = fs.readFileSync(INDEX_HTML_PATH, 'utf-8')

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function absolutePhotoUrl(assetId) {
  return assetId ? `${API_URL}/api/public/landing-photos/${assetId}` : null
}

/** Mesma prioridade de useLandingMetaTags (client-side): heroTitle > tenantName
 * pro título, heroSubtitle > aboutText pra descrição, hero > logo pra imagem. */
function buildMeta(page, slug) {
  const title = page ? `${page.heroTitle || page.tenantName} | ${page.tenantName}` : 'ArenaHub'
  const rawDescription = page ? page.heroSubtitle || page.aboutText || '' : 'Sistema de gestão de quadras esportivas'
  const description = rawDescription.slice(0, 160)
  const image = page ? absolutePhotoUrl(page.hero?.id) || absolutePhotoUrl(page.logo?.id) || DEFAULT_OG_IMAGE : DEFAULT_OG_IMAGE
  const url = `${SITE_URL}/site/${slug}`
  return { title, description, image, url }
}

function injectMeta(html, meta) {
  const title = escapeHtml(meta.title)
  const description = escapeHtml(meta.description)
  const image = escapeHtml(meta.image)
  const url = escapeHtml(meta.url)

  return html
    .replace(/<title>.*?<\/title>/, `<title>${title}</title>`)
    .replace(
      /<meta name="description" content=".*?" \/>/,
      `<meta name="description" content="${description}" />`,
    )
    .replace(
      '</head>',
      [
        `<meta property="og:type" content="website" />`,
        `<meta property="og:title" content="${title}" />`,
        `<meta property="og:description" content="${description}" />`,
        `<meta property="og:image" content="${image}" />`,
        `<meta property="og:url" content="${url}" />`,
        `<meta name="twitter:card" content="summary_large_image" />`,
        `<meta name="twitter:title" content="${title}" />`,
        `<meta name="twitter:description" content="${description}" />`,
        `<meta name="twitter:image" content="${image}" />`,
        '</head>',
      ].join('\n    '),
    )
}

async function fetchLandingPage(slug) {
  try {
    const res = await fetch(`${API_URL}/api/public/site/${encodeURIComponent(slug)}`, {
      signal: AbortSignal.timeout(4000),
    })
    if (!res.ok) return null
    return await res.json()
  } catch {
    // Backend fora do ar ou lento: cai no fallback genérico em vez de
    // derrubar a página pro visitante — nunca deixa a falha de meta tag
    // virar uma falha de navegação.
    return null
  }
}

/** Projeto importado (.zip feito fora do sistema): proxy dos arquivos do
 * backend. O backend já injeta <base> e o CSP sandbox (origem opaca — o
 * código de terceiros não enxerga o localStorage/token do ArenaHub). */
async function proxyProjectFile(res, slug, filePath) {
  try {
    const upstream = await fetch(
      `${API_URL}/api/public/site-files/${encodeURIComponent(slug)}/${filePath.split('/').map(encodeURIComponent).join('/')}`,
      { signal: AbortSignal.timeout(8000) },
    )
    if (!upstream.ok) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Arquivo não encontrado')
      return
    }
    const headers = {
      'Content-Type': upstream.headers.get('content-type') || 'application/octet-stream',
      'Cache-Control': upstream.headers.get('cache-control') || 'public, max-age=60',
      'Access-Control-Allow-Origin': '*',
      'Content-Security-Policy': 'sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals',
      'X-Content-Type-Options': 'nosniff',
    }
    res.writeHead(200, headers)
    res.end(Buffer.from(await upstream.arrayBuffer()))
  } catch {
    res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Não foi possível carregar a página')
  }
}

async function handleSitePage(req, res, slug) {
  const page = await fetchLandingPage(slug)
  if (page?.custom) return proxyProjectFile(res, slug, '')
  const meta = buildMeta(page, slug)
  const html = injectMeta(baseHtml, meta)

  res.writeHead(page ? 200 : 404, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': META_CACHE_CONTROL,
  })
  res.end(html)
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`)
  const siteMatch = url.pathname.match(/^\/site\/([^/]+)\/?$/)

  // /site/:slug/<arquivo> — só existe no modo "projeto importado".
  const fileMatch = url.pathname.match(/^\/site\/([^/]+)\/(.+)$/)
  if (fileMatch && req.method === 'GET') {
    proxyProjectFile(res, decodeURIComponent(fileMatch[1]), decodeURIComponent(fileMatch[2])).catch(() => {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Internal Server Error')
    })
    return
  }

  if (siteMatch && req.method === 'GET') {
    handleSitePage(req, res, decodeURIComponent(siteMatch[1])).catch((err) => {
      console.error('Erro ao montar meta tags de /site/:slug', err)
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Internal Server Error')
    })
    return
  }

  handler(req, res, {
    public: DIST_DIR,
    rewrites: [{ source: '**', destination: '/index.html' }],
  })
})

server.listen(PORT, () => {
  console.log(`frontend server ouvindo na porta ${PORT} (API_URL=${API_URL})`)
})
