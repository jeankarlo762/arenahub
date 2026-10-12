import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { loadSiteResponse, SiteTarget } from '../services/landing-site-import.service'
import { PUBLIC_SITE_FILES_PATH, PUBLIC_SITE_PREVIEW_PATH } from '../services/landing-page.service'

// Rotas PÚBLICAS que servem o site estático importado para a landing page
// (ver landing-site-import.service.ts). Registradas dentro de publicRoutes
// (prefixo /api/public). São o conteúdo de um iframe: a página pública faz
// <iframe src="/api/public/site-files/:slug/">; o preview do admin usa
// /site-preview/:token/ (token curto no caminho, ver signPreviewToken).

// Uma página com muitos arquivos faz dezenas de pedidos por visita; o limite global (300/min) é baixo para isso.
const rateLimit = { config: { rateLimit: { max: 1200, timeWindow: '1 minute' } } }

type Params = { slug?: string; token?: string; '*'?: string }

function serve(targetOf: (p: Params) => SiteTarget, basePath: string, keyOf: (p: Params) => string) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const params = request.params as Params
    const prefix = `${basePath}/${encodeURIComponent(keyOf(params))}/`
    const result = await loadSiteResponse(targetOf(params), params['*'] ?? '', prefix)
    if (!result) {
      return reply.status(404).type('text/plain; charset=utf-8').send('Página não encontrada')
    }
    // helmet manda X-Frame-Options: SAMEORIGIN, que impediria o front (outro domínio) de embutir esta resposta;
    // quem controla o embutimento aqui é o frame-ancestors do CSP. O helmet grava direto na resposta bruta,
    // por isso reply.removeHeader() não o enxerga — precisa ser removido do `raw`.
    reply.raw.removeHeader('X-Frame-Options')
    reply.removeHeader('X-Frame-Options')
    for (const [name, value] of Object.entries(result.headers)) reply.header(name, value)
    return reply.status(200).send(result.body)
  }
}

// /site-files/:slug (sem barra final) quebraria os caminhos relativos do site: redireciona para a forma com barra.
function addTrailingSlash(request: FastifyRequest, reply: FastifyReply) {
  const [pathname, query] = request.url.split('?')
  return reply.redirect(302, `${pathname}/${query ? `?${query}` : ''}`)
}

export async function landingSiteFilesRoutes(app: FastifyInstance) {
  const bySlug = serve((p) => ({ kind: 'slug', slug: p.slug as string }), PUBLIC_SITE_FILES_PATH, (p) => p.slug as string)
  app.get('/site-files/:slug', rateLimit, addTrailingSlash)
  app.get('/site-files/:slug/', rateLimit, bySlug)
  app.get('/site-files/:slug/*', rateLimit, bySlug)

  const byToken = serve((p) => ({ kind: 'preview', token: p.token as string }), PUBLIC_SITE_PREVIEW_PATH, (p) => p.token as string)
  app.get('/site-preview/:token', rateLimit, addTrailingSlash)
  app.get('/site-preview/:token/', rateLimit, byToken)
  app.get('/site-preview/:token/*', rateLimit, byToken)
}
