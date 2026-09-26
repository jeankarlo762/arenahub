// Enriquecimento via busca web: acha Instagram e site próprio de um lead sem
// site próprio. O provedor fica atrás de SearchProvider (hoje Tavily). A
// extração é pura (testável com resposta mockada).
import { env } from '../config/env'
import { classifyDomain, normalizeNameTokens } from './domain-classifier.service'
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

// Guias/agregadores além dos já cobertos pelo domain-classifier.
const EXTRA_IGNORED_HOSTS = [
  'wanderlog.com', 'hotelsantacatarina.com', 'guiaviajarmelhor.com.br', 'guiadoturismobrasil.com', 'tripadvisor.com',
  'kayak.com', 'hoteis.com', 'hurb.com', 'zoover.com', 'facebook.com', 'yelp.com', 'foursquare.com', 'apontador.com.br',
  'telelistas.net', 'guiamais.com.br', 'cnpj.biz', 'wikipedia.org', 'mercadolivre.com.br',
]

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
  if (EXTRA_IGNORED_HOSTS.some((d) => host === d || host.endsWith(`.${d}`))) return false
  return classifySite(link).kind === 'site_proprio' && classifyDomain(host) === 'candidato'
}

function isBioHost(link: string): boolean {
  try {
    return classifyDomain(new URL(link).hostname) === 'link_na_bio'
  } catch {
    return false
  }
}

export function extractFromResults(results: SearchResult[], leadName: string): EnrichmentResult {
  const out: EnrichmentResult = { instagramHandle: null, foundWebsite: null, bioUrl: null }
  for (const r of results) {
    if (!r.url || !mentionsBusiness(r, leadName)) continue
    let url: URL
    try {
      url = new URL(r.url)
    } catch {
      continue
    }
    if (!out.instagramHandle && isInstagramHost(url.hostname)) out.instagramHandle = extractInstagramHandle(r.url)
    else if (!out.foundWebsite && isOwnDomain(r.url)) out.foundWebsite = url.origin // a página achada pode ser interna
    else if (!out.bioUrl && isBioHost(r.url)) out.bioUrl = r.url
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

export async function enrichWithSearch(leadName: string, city: string | null, custom?: SearchProvider): Promise<EnrichmentResult | null> {
  const p = custom ?? getProvider()
  if (!p) return null
  const results = await p.search(`"${leadName}" ${city ?? ''}`.trim())
  return extractFromResults(results, leadName)
}
