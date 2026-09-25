// Classifica um domínio em uma das 4 categorias da presença digital. Puro e
// testável — sem I/O. As listas são configuráveis (arrays exportados).
export type DomainCategory = 'rede_social' | 'link_na_bio' | 'plataforma' | 'candidato'

export const REDE_SOCIAL_DOMAINS = [
  'instagram.com', 'facebook.com', 'fb.com', 'fb.me', 'tiktok.com', 'youtube.com', 'youtu.be',
  'wa.me', 'api.whatsapp.com', 'whatsapp.com', 't.me', 'telegram.me', 'twitter.com', 'x.com',
  'linkedin.com', 'pinterest.com', 'kwai.com',
]

export const LINK_NA_BIO_DOMAINS = [
  'linktr.ee', 'beacons.ai', 'bio.link', 'lnk.bio', 'taplink.cc', 'linkin.bio', 'campsite.bio',
  'msha.ke', 'bio.site', 'allmylinks.com', 'solo.to', 'hoo.be', 'linkme.bio', 'carrd.co',
  'linkpop.com', 'linke.to',
]

// Agregadores/plataformas onde o negócio tem página, mas não é site próprio.
// Suporta padrões com "*" (glob simples) para famílias de domínio.
export const PLATAFORMA_DOMAINS = [
  'booking.com', 'airbnb.*', 'trivago.*', 'tripadvisor.*', 'decolar.com', 'expedia.*',
  'hoteis.com', 'ifood.com.br', 'doctoralia.com.br', 'agendor.com.br', 'solutudo.com.br',
  'pousada.biz', '*.hotelsantacatarina.com', '*.hoteis-em-suldobrasil.com',
  // encurtadores genéricos — não são site próprio nem se enquadram nas outras categorias
  'bit.ly', 'tinyurl.com', 'goo.gl', 'is.gd', 'cutt.ly', 'rb.gy', 'ow.ly', 't.co', 'tiny.cc', 'shorturl.at',
  // perfis do próprio Google — não são site próprio
  'business.site', 'g.page', 'maps.app.goo.gl', 'google.com',
]

function normalizeHost(hostname: string): string {
  return hostname.toLowerCase().replace(/^www\./, '')
}

// "*.foo.com" vira /^([a-z0-9-]+\.)*foo\.com$/; "foo.*" vira /^foo\.[a-z]+$/
function globToRegExp(pattern: string): RegExp {
  const escaped = pattern
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('[a-z0-9.-]*')
  return new RegExp(`^${escaped}$`)
}

function matchesList(host: string, list: string[]): boolean {
  return list.some((d) => {
    if (d.includes('*')) return globToRegExp(d).test(host)
    return host === d || host.endsWith(`.${d}`)
  })
}

export function classifyDomain(hostname: string): DomainCategory {
  const host = normalizeHost(hostname)
  if (matchesList(host, REDE_SOCIAL_DOMAINS)) return 'rede_social'
  if (matchesList(host, LINK_NA_BIO_DOMAINS)) return 'link_na_bio'
  if (matchesList(host, PLATAFORMA_DOMAINS)) return 'plataforma'
  return 'candidato'
}

// Palavras genéricas de segmento — removidas antes de comparar nome↔domínio.
const GENERIC_WORDS = new Set([
  'pousada', 'hotel', 'hostel', 'clinica', 'clínica', 'restaurante', 'academia', 'arena',
  'estudio', 'estúdio', 'salao', 'salão', 'espaco', 'espaço', 'quadra', 'quadras',
  'de', 'do', 'da', 'dos', 'das', 'e', 'em', 'the', 'and',
])

// "Baiuka Pousada" -> ["baiuka"]; remove acento, minúsculas, tira genéricas.
export function normalizeNameTokens(name: string): string[] {
  const normalized = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
  return normalized
    .split(/\s+/)
    .filter(Boolean)
    .filter((w) => !GENERIC_WORDS.has(w))
}

// Domínio "bate" com o nome quando algum token significativo do nome aparece
// no domínio (sem acento/pontuação) — ex: "baiuka" em "baiukapousada.com.br".
export function nameMatchesDomain(name: string, hostname: string): boolean {
  const tokens = normalizeNameTokens(name)
  if (tokens.length === 0) return false
  const domainSlug = normalizeHost(hostname).replace(/\.[a-z.]+$/, '').replace(/[^a-z0-9]/g, '')
  return tokens.some((t) => t.length >= 3 && domainSlug.includes(t))
}
