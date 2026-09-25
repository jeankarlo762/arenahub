// Classifica a presença digital de um lead a partir do websiteUri do Places:
// domínio -> (se link-na-bio) extrai links de saída -> valida candidato.
// Sem fallback de busca (SERP) — só o que dá pra resolver a partir do Places.
import { classifyDomain, nameMatchesDomain } from './domain-classifier.service'

export type StatusSite = 'sem_site' | 'so_redes' | 'so_plataforma' | 'site_quebrado' | 'site_proprio' | 'verificar'

export interface LinksEncontrados {
  instagram?: string
  whatsapp?: string
  linktree?: string
  booking?: string
  outros?: string[]
}

export interface ClassificacaoSite {
  status: StatusSite
  siteUrl: string | null
  linksEncontrados: LinksEncontrados
  fonte: 'maps' | 'linktree' | null
}

const REQUEST_TIMEOUT_MS = 8000
const MAX_REDIRECTS = 5
const PARKED_MARKERS = [
  'domain for sale', 'this domain is for sale', 'parked', 'buy this domain',
  'godaddy', 'hostgator', 'página padrão', 'pagina padrao', 'domain parking',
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

// Evita seguir redirect/fetch pra rede interna (SSRF).
function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase()
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return true
  if (/^\[.*\]$/.test(h)) return true
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/)
  if (!m) return false
  const [a, b] = [Number(m[1]), Number(m[2])]
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
}

async function safeFetch(url: string, method: 'HEAD' | 'GET'): Promise<Response | null> {
  try {
    return await fetch(url, {
      method,
      redirect: 'manual',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ArenaHubBot/1.0)' },
    })
  } catch {
    return null
  }
}

async function followRedirects(startUrl: string): Promise<{ finalUrl: URL; broken: boolean }> {
  let current = new URL(startUrl)
  for (let hop = 0; hop < MAX_REDIRECTS; hop++) {
    if (isPrivateHost(current.hostname)) return { finalUrl: current, broken: true }
    let res = await safeFetch(current.href, 'HEAD')
    if (!res || res.status === 405 || res.status === 403 || res.status === 501) res = await safeFetch(current.href, 'GET')
    if (!res) return { finalUrl: current, broken: true }
    const location = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null
    if (!location) return { finalUrl: current, broken: res.status >= 400 }
    try {
      current = new URL(location, current)
    } catch {
      return { finalUrl: current, broken: true }
    }
  }
  return { finalUrl: current, broken: false }
}

function isParkedPage(html: string): boolean {
  const lower = html.toLowerCase()
  return PARKED_MARKERS.some((m) => lower.includes(m))
}

function onlyDigits(v: string): string {
  return v.replace(/\D/g, '')
}

function isInstagramHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^www\./, '')
  return h === 'instagram.com' || h.endsWith('.instagram.com')
}

function isWhatsappHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^www\./, '')
  return h === 'wa.me' || h === 'whatsapp.com' || h.endsWith('.whatsapp.com')
}

function isBookingHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^www\./, '')
  return h === 'booking.com' || h.endsWith('.booking.com')
}

function addLink(links: LinksEncontrados, url: URL) {
  if (isInstagramHost(url.hostname)) links.instagram = url.href
  else if (isWhatsappHost(url.hostname)) links.whatsapp = url.href
  else if (url.hostname.replace(/^www\./, '') === 'linktr.ee') links.linktree = url.href
  else if (isBookingHost(url.hostname)) links.booking = url.href
  else (links.outros ??= []).push(url.href)
}

// Busca a página de um link-na-bio (ex.: Linktree) e extrai todos os links
// de saída, classificando cada um pela mesma regra de domínio.
async function extractLinksFromBioPage(bioUrl: string): Promise<{ links: LinksEncontrados; candidatos: URL[] }> {
  const links: LinksEncontrados = {}
  const candidatos: URL[] = []
  const res = await safeFetch(bioUrl, 'GET')
  if (!res || !res.ok) return { links, candidatos }
  const html = await res.text().catch(() => '')
  const hrefs = [...html.matchAll(/href=["']([^"']+)["']/gi)].map((m) => m[1])
  const seen = new Set<string>()
  for (const href of hrefs) {
    const url = parseUrl(href)
    if (!url || isPrivateHost(url.hostname) || seen.has(url.href)) continue
    seen.add(url.href)
    addLink(links, url)
    if (classifyDomain(url.hostname) === 'candidato') candidatos.push(url)
  }
  return { links, candidatos }
}

// GET no candidato, segue redirect, checa domínio estacionado e presença do
// nome do negócio ou telefone no HTML.
async function validateCandidate(
  url: URL,
  leadName: string,
  leadPhone: string | null,
): Promise<{ status: 'site_proprio' | 'site_quebrado' | 'verificar'; finalUrl: string }> {
  const { finalUrl, broken } = await followRedirects(url.href)
  if (broken || isPrivateHost(finalUrl.hostname)) return { status: 'site_quebrado', finalUrl: finalUrl.href }

  const res = await safeFetch(finalUrl.href, 'GET')
  if (!res) return { status: 'site_quebrado', finalUrl: finalUrl.href }
  if (res.status === 404 || res.status >= 500) return { status: 'site_quebrado', finalUrl: finalUrl.href }
  if (res.status !== 200) return { status: 'verificar', finalUrl: finalUrl.href }

  const html = await res.text().catch(() => '')
  if (isParkedPage(html)) return { status: 'site_quebrado', finalUrl: finalUrl.href }

  const digitsPhone = leadPhone ? onlyDigits(leadPhone) : ''
  const htmlLower = html.toLowerCase()
  const nameTokenMatch = nameMatchesDomain(leadName, finalUrl.hostname)
  const nameInHtml = leadName
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 4)
    .some((w) => htmlLower.includes(w))
  const phoneInHtml = digitsPhone.length >= 8 && onlyDigits(html).includes(digitsPhone)

  if (nameTokenMatch || nameInHtml || phoneInHtml) return { status: 'site_proprio', finalUrl: finalUrl.href }
  return { status: 'verificar', finalUrl: finalUrl.href }
}

// Orquestra a classificação de presença digital de um lead a partir do
// websiteUri do Places. Sem fallback de busca — para em "verificar"/"sem_site"
// quando não há o que mais resolver.
export async function classifyPresencaDigital(
  website: string | null | undefined,
  leadName: string,
  leadPhone: string | null,
): Promise<ClassificacaoSite> {
  const url = website ? parseUrl(website) : null
  if (!url) return { status: 'sem_site', siteUrl: null, linksEncontrados: {}, fonte: null }

  const category = classifyDomain(url.hostname)

  if (category === 'rede_social') {
    const links: LinksEncontrados = {}
    addLink(links, url)
    return { status: 'so_redes', siteUrl: url.href, linksEncontrados: links, fonte: 'maps' }
  }

  if (category === 'plataforma') {
    const links: LinksEncontrados = {}
    addLink(links, url)
    return { status: 'so_plataforma', siteUrl: url.href, linksEncontrados: links, fonte: 'maps' }
  }

  if (category === 'link_na_bio') {
    const { links, candidatos } = await extractLinksFromBioPage(url.href)
    if (candidatos.length === 0) {
      return { status: 'so_redes', siteUrl: url.href, linksEncontrados: links, fonte: 'linktree' }
    }
    const validated = await validateCandidate(candidatos[0], leadName, leadPhone)
    if (validated.status === 'site_proprio') links.outros = (links.outros ?? []).filter((u) => u !== validated.finalUrl)
    return {
      status: validated.status === 'site_proprio' ? 'site_proprio' : validated.status,
      siteUrl: validated.status === 'site_quebrado' ? candidatos[0].href : validated.finalUrl,
      linksEncontrados: links,
      fonte: 'linktree',
    }
  }

  // category === 'candidato' — website próprio direto no Places.
  const validated = await validateCandidate(url, leadName, leadPhone)
  return {
    status: validated.status,
    siteUrl: validated.status === 'site_quebrado' ? url.href : validated.finalUrl,
    linksEncontrados: {},
    fonte: 'maps',
  }
}
