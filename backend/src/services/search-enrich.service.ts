// Enriquecimento via busca web: acha Instagram e site próprio de um lead sem
// site próprio. O provedor fica atrás de SearchProvider (hoje Tavily). A
// extração é pura (testável com resposta mockada).
import { env } from '../config/env'
import type { AddressComponent } from './places.service'
import { classifyDomain, domainRelatesToBusiness, isBlockedDomain, isSocialHost, normalizeNameTokens } from './domain-classifier.service'
import { classifySite, extractInstagramHandle, isInstagramHost } from './site-kind.service'

export interface SearchResult {
  title: string
  url: string
  content: string
}
export interface EnrichmentResult {
  instagramHandle: string | null
  foundWebsite: string | null
  bioUrl: string | null // página de link na bio citada nos resultados (resolvida sem gastar busca)
  // Nome bateu mas a cidade não (ou houve empate entre perfis): é só sugestão, precisa de confirmação.
  instagramVerificar: boolean
  foundWebsiteVerificar: boolean
}

// Onde o lead fica, pra separar homônimos de outras cidades.
export interface LeadLocation {
  city: string | null
  state: string | null // sigla ou nome
  address?: string | null // formattedAddress do Places
  addressComponents?: AddressComponent[] | null
}

export class SearchQuotaError extends Error {}

export interface SearchProvider {
  search(query: string): Promise<SearchResult[]>
}

const TAVILY_URL = 'https://api.tavily.com/search'
const TIMEOUT_MS = 15000

export class TavilyProvider implements SearchProvider {
  constructor(private readonly apiKey: string) {}

  async search(query: string): Promise<SearchResult[]> {
    const res = await fetch(TAVILY_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, search_depth: 'basic', max_results: 10 }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (res.status === 429 || res.status === 432 || res.status === 433) throw new SearchQuotaError(`Tavily: limite de cota (${res.status})`)
    if (!res.ok) throw new Error(`Tavily respondeu ${res.status}`)
    const data = (await res.json()) as { results?: Partial<SearchResult>[] }
    return (data.results ?? []).map((r) => ({ title: r.title ?? '', url: r.url ?? '', content: r.content ?? '' }))
  }
}

function fold(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

// O nome do negócio (sem palavras genéricas) precisa aparecer no título ou conteúdo — evita homônimos.
function mentionsBusiness(r: SearchResult, leadName: string): boolean {
  const text = fold(`${r.title} ${r.content}`)
  const tokens = normalizeNameTokens(leadName).filter((t) => t.length >= 3)
  if (tokens.length === 0) return text.includes(fold(leadName).trim())
  return tokens.every((t) => text.includes(t))
}

function isOwnDomain(link: string): boolean {
  let host: string
  try {
    host = new URL(link).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return false
  }
  if (isBlockedDomain(host) || isSocialHost(host)) return false
  return classifySite(link).kind === 'site_proprio' && classifyDomain(host) === 'candidato'
}

function isBioHost(link: string): boolean {
  try {
    return classifyDomain(new URL(link).hostname) === 'link_na_bio'
  } catch {
    return false
  }
}

const STATES: Record<string, string> = {
  ac: 'acre', al: 'alagoas', ap: 'amapa', am: 'amazonas', ba: 'bahia', ce: 'ceara', df: 'distrito federal',
  es: 'espirito santo', go: 'goias', ma: 'maranhao', mt: 'mato grosso', ms: 'mato grosso do sul', mg: 'minas gerais',
  pa: 'para', pb: 'paraiba', pr: 'parana', pe: 'pernambuco', pi: 'piaui', rj: 'rio de janeiro', rn: 'rio grande do norte',
  rs: 'rio grande do sul', ro: 'rondonia', rr: 'roraima', sc: 'santa catarina', sp: 'sao paulo', se: 'sergipe', to: 'tocantins',
}
const STREET_PREFIX = /^(rua|r\.|av|av\.|avenida|rod|rodovia|estrada|travessa|alameda|praca|servidao|beco)\b/

// Termos "fortes": cidade e localidades do endereço (bairro/cidade vizinha). Estado sozinho é "fraco" —
// vários homônimos existem dentro do mesmo estado.
function locationTerms(loc: LeadLocation): { strong: string[]; weak: string[] } {
  const strong = new Set<string>()
  if (loc.city) strong.add(fold(loc.city).trim())
  for (const part of (loc.address ?? '').split(/[,\-–]/)) {
    const t = fold(part).trim()
    if (t.length >= 4 && t.length <= 40 && !/\d/.test(t) && !STREET_PREFIX.test(t) && !/^brasil$/.test(t)) strong.add(t)
  }
  // Componentes do Places (New): município, distrito, bairro, localidade... entram como fortes.
  // Estado vira fraco; rua, número, CEP e país não identificam o lugar.
  const weak = new Set<string>()
  for (const c of loc.addressComponents ?? []) {
    const types = c.types ?? []
    if (types.some((t) => ['route', 'street_number', 'postal_code', 'postal_code_suffix', 'country', 'premise', 'subpremise'].includes(t))) continue
    const target = types.includes('administrative_area_level_1') ? weak : strong
    for (const text of [c.longText, c.shortText]) {
      const t = fold(text ?? '').trim()
      if (t.length >= (target === weak ? 2 : 4) && t.length <= 40 && !/\d/.test(t)) target.add(t)
    }
  }
  const st = fold(loc.state ?? '').trim()
  if (st) {
    weak.add(st)
    if (STATES[st]) weak.add(STATES[st])
    const abbr = Object.keys(STATES).find((k) => STATES[k] === st)
    if (abbr) weak.add(abbr)
  }
  return { strong: [...strong].filter(Boolean), weak: [...weak] }
}

function hasWord(text: string, term: string): boolean {
  return new RegExp(`(^|[^a-z0-9])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(text)
}

type Strength = 'forte' | 'fraca'

// Cidade/localidade no título ou conteúdo = forte; só estado (SC, Santa Catarina) = fraca; nada = null.
function locationStrength(r: SearchResult, loc: LeadLocation): Strength | null {
  const text = fold(`${r.title} ${r.content}`)
  const terms = locationTerms(loc)
  if (terms.strong.some((t) => hasWord(text, t))) return 'forte'
  if (terms.weak.some((t) => hasWord(text, t))) return 'fraca'
  return null
}

export function extractFromResults(results: SearchResult[], leadName: string, loc: LeadLocation): EnrichmentResult {
  const out: EnrichmentResult = { instagramHandle: null, foundWebsite: null, bioUrl: null, instagramVerificar: false, foundWebsiteVerificar: false }
  const insta: { handle: string; strength: Strength }[] = []
  const sites: { origin: string; strength: Strength }[] = []

  for (const r of results) {
    if (!r.url || !mentionsBusiness(r, leadName)) continue
    // Nome bateu mas a cidade não: só entra como sugestão ("fraca"), nunca como confirmado.
    const strength = locationStrength(r, loc) ?? 'fraca'
    let url: URL
    try {
      url = new URL(r.url)
    } catch {
      continue
    }
    if (isInstagramHost(url.hostname)) {
      const handle = extractInstagramHandle(r.url)
      if (handle) insta.push({ handle, strength })
    } else if (isOwnDomain(r.url)) {
      sites.push({ origin: url.origin, strength }) // a página achada pode ser interna
    } else if (!out.bioUrl && isBioHost(r.url) && strength === 'forte') {
      out.bioUrl = r.url
    }
  }

  // Instagram: prefere perfil com a cidade no snippet; vários fortes diferentes = empate -> verificar.
  const fortes = [...new Map(insta.filter((i) => i.strength === 'forte').map((i) => [i.handle, i])).values()]
  if (fortes.length > 0) {
    out.instagramHandle = fortes[0].handle
    out.instagramVerificar = fortes.length > 1
  } else if (insta.length > 0) {
    out.instagramHandle = insta[0].handle
    out.instagramVerificar = true
  }

  // Só é confirmado se a cidade bate (forte) E o domínio tem relação com o nome/@; senão "verificar".
  const handle = out.instagramHandle
  const related = (x: { origin: string }) => domainRelatesToBusiness(new URL(x.origin).hostname, leadName, handle)
  const siteForte = sites.find((x) => x.strength === 'forte' && related(x))
  if (siteForte) out.foundWebsite = siteForte.origin
  else if (sites.length > 0) {
    out.foundWebsite = (sites.find(related) ?? sites[0]).origin
    out.foundWebsiteVerificar = true
  }
  return out
}

let provider: SearchProvider | null | undefined
function getProvider(): SearchProvider | null {
  if (provider === undefined) provider = env.TAVILY_API_KEY ? new TavilyProvider(env.TAVILY_API_KEY) : null
  return provider
}

export function isSearchConfigured(): boolean {
  return getProvider() !== null
}

// Segunda busca: com o @ do Instagram, procura o domínio próprio. Aceita o domínio se o nome do
// negócio OU o @ aparece no título/conteúdo; a cidade confirma, senão fica "verificar".
export function extractSiteByHandle(results: SearchResult[], leadName: string, handle: string, loc: LeadLocation): { foundWebsite: string; verificar: boolean } | null {
  const h = fold(handle)
  const sites: { origin: string; strength: Strength }[] = []
  for (const r of results) {
    if (!r.url || !isOwnDomain(r.url)) continue
    if (!mentionsBusiness(r, leadName) && !fold(`${r.title} ${r.content}`).includes(h)) continue
    sites.push({ origin: new URL(r.url).origin, strength: locationStrength(r, loc) ?? 'fraca' })
  }
  const related = (x: { origin: string }) => domainRelatesToBusiness(new URL(x.origin).hostname, leadName, handle)
  const forte = sites.find((x) => x.strength === 'forte' && related(x))
  if (forte) return { foundWebsite: forte.origin, verificar: false }
  return sites.length > 0 ? { foundWebsite: (sites.find(related) ?? sites[0]).origin, verificar: true } : null
}

export async function enrichWithSearch(leadName: string, loc: LeadLocation, custom?: SearchProvider, knownHandle?: string | null): Promise<EnrichmentResult | null> {
  const p = custom ?? getProvider()
  if (!p) return null
  const results = await p.search(`"${leadName}" ${loc.city ?? ''}`.trim())
  const out = extractFromResults(results, leadName, loc)
  const handle = out.instagramHandle ?? knownHandle
  if (!out.foundWebsite && handle) {
    const seen = new Set(results.map((r) => r.url))
    const extra: SearchResult[] = []
    for (const q of [`"${handle}"`, `"${leadName}" site oficial`]) {
      for (const r of await p.search(q)) if (!seen.has(r.url)) { seen.add(r.url); extra.push(r) }
    }
    const site = extractSiteByHandle(extra, leadName, handle, loc)
    if (site) {
      out.foundWebsite = site.foundWebsite
      out.foundWebsiteVerificar = site.verificar
    }
  }
  return out
}
