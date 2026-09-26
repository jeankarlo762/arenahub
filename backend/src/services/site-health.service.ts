// Health check de um site: GET com timeout de 8s seguindo redirects.
export type SiteHealth = 'ok' | 'fora_do_ar' | 'sem_https' | 'dominio_parado'

const TIMEOUT_MS = 8000
const MAX_REDIRECTS = 5
const PARKED_MARKERS = [
  'domain for sale', 'this domain is for sale', 'buy this domain', 'domain parking', 'parked domain',
  'domínio à venda', 'dominio a venda', 'este domínio está à venda', 'página padrão', 'pagina padrao',
  'sedoparking', 'hugedomains', 'dan.com', 'afternic',
]

// Evita seguir redirect/fetch pra rede interna (SSRF).
export function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase()
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return true
  if (/^\[.*\]$/.test(h)) return true
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/)
  if (!m) return false
  const [a, b] = [Number(m[1]), Number(m[2])]
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
}

export function isParkedPage(html: string): boolean {
  const lower = html.toLowerCase()
  return PARKED_MARKERS.some((m) => lower.includes(m))
}

async function getFollowing(startUrl: URL): Promise<{ finalUrl: URL; status: number; html: string } | null> {
  let current = startUrl
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (isPrivateHost(current.hostname)) return null
    let res: Response
    try {
      res = await fetch(current.href, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ArenaHubBot/1.0)' },
      })
    } catch {
      return null
    }
    const location = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null
    if (!location) {
      const html = res.status === 200 ? await res.text().catch(() => '') : ''
      return { finalUrl: current, status: res.status, html }
    }
    try {
      current = new URL(location, current)
    } catch {
      return null
    }
  }
  return null
}

export function parseSiteUrl(raw: string): URL | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  try {
    return new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`)
  } catch {
    return null
  }
}

export async function checkSiteHealth(rawUrl: string): Promise<{ status: SiteHealth; finalUrl: string; html: string }> {
  const start = parseSiteUrl(rawUrl)
  if (!start) return { status: 'fora_do_ar', finalUrl: rawUrl, html: '' }

  let result = await getFollowing(start)
  // HTTPS inacessível mas HTTP responde: o site existe, só não tem certificado válido.
  if ((!result || result.status >= 400) && start.protocol === 'https:') {
    const http = new URL(start.href)
    http.protocol = 'http:'
    const fallback = await getFollowing(http)
    if (fallback && fallback.status < 400) return { status: 'sem_https', finalUrl: fallback.finalUrl.href, html: fallback.html }
  }
  if (!result || result.status >= 400) return { status: 'fora_do_ar', finalUrl: (result?.finalUrl ?? start).href, html: '' }

  if (isParkedPage(result.html)) return { status: 'dominio_parado', finalUrl: result.finalUrl.href, html: result.html }
  if (result.finalUrl.protocol !== 'https:') return { status: 'sem_https', finalUrl: result.finalUrl.href, html: result.html }
  return { status: 'ok', finalUrl: result.finalUrl.href, html: result.html }
}
