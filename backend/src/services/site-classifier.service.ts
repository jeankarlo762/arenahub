// Classifica o "website" de um lead: sem site, só link de rede/bio, site próprio
// que redireciona pra rede, ou site próprio de verdade.
export type StatusSite = 'sem_nada' | 'so_link_rede' | 'redireciona_rede' | 'site_proprio'

const MAX_REDIRECTS = 5
const REQUEST_TIMEOUT_MS = 6000

const BLOCKED_DOMAINS = [
  // mensageiros e redes sociais
  'wa.me', 'whatsapp.com', 'api.whatsapp.com', 'instagram.com', 'facebook.com', 'fb.com', 'fb.me',
  'youtube.com', 'youtu.be', 'tiktok.com', 't.me', 'telegram.me', 'twitter.com', 'x.com',
  'linkedin.com', 'pinterest.com', 'kwai.com',
  // link-in-bio
  'linktr.ee', 'beacons.ai', 'bio.link', 'linkin.bio', 'lnk.bio', 'campsite.bio', 'taplink.cc',
  'carrd.co', 'solo.to', 'msha.ke', 'linkpop.com', 'allmylinks.com', 'bio.site', 'linke.to',
  // encurtadores
  'bit.ly', 'tinyurl.com', 'goo.gl', 'is.gd', 'cutt.ly', 'rb.gy', 'ow.ly', 't.co', 'tiny.cc', 'shorturl.at',
  // perfis do próprio Google (não são site próprio)
  'business.site', 'g.page', 'maps.app.goo.gl', 'google.com',
]

function parseUrl(raw: string): URL | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  try {
    return new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`)
  } catch {
    return null
  }
}

export function isBlockedDomain(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^www\./, '')
  return BLOCKED_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`))
}

// Evita seguir redirect pra rede interna (SSRF).
function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase()
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return true
  if (/^\[.*\]$/.test(h)) return true
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/)
  if (!m) return false
  const [a, b] = [Number(m[1]), Number(m[2])]
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
}

async function fetchNoFollow(url: string, method: 'HEAD' | 'GET'): Promise<Response> {
  return fetch(url, {
    method,
    redirect: 'manual',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ArenaHubBot/1.0)' },
  })
}

// Segue até MAX_REDIRECTS saltos olhando o header Location de respostas 3xx.
// Se der erro de rede no meio, devolve o último destino conhecido.
export async function followRedirects(startUrl: string): Promise<URL> {
  let current = new URL(startUrl)
  for (let hop = 0; hop < MAX_REDIRECTS; hop++) {
    if (isPrivateHost(current.hostname)) return current
    let res: Response
    try {
      res = await fetchNoFollow(current.href, 'HEAD')
      // alguns servidores rejeitam HEAD
      if (res.status === 405 || res.status === 403 || res.status === 501) res = await fetchNoFollow(current.href, 'GET')
    } catch {
      try {
        res = await fetchNoFollow(current.href, 'GET')
      } catch {
        return current
      }
    }
    const location = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null
    if (!location) return current
    try {
      current = new URL(location, current)
    } catch {
      return current
    }
  }
  return current
}

function isInstagram(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^www\./, '')
  return host === 'instagram.com' || host.endsWith('.instagram.com')
}

// Só guarda a URL do perfil quando o destino final é o Instagram — não abre a página.
export async function classifySite(
  website: string | null | undefined,
): Promise<{ statusSite: StatusSite; destinoReal: string | null; instagram: string | null }> {
  const url = website ? parseUrl(website) : null
  if (!url) return { statusSite: 'sem_nada', destinoReal: null, instagram: null }
  if (isBlockedDomain(url.hostname)) {
    return { statusSite: 'so_link_rede', destinoReal: url.href, instagram: isInstagram(url.hostname) ? url.href : null }
  }

  const finalUrl = await followRedirects(url.href)
  return {
    statusSite: isBlockedDomain(finalUrl.hostname) ? 'redireciona_rede' : 'site_proprio',
    destinoReal: finalUrl.href,
    instagram: isInstagram(finalUrl.hostname) ? finalUrl.href : null,
  }
}
