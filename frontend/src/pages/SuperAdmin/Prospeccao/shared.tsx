import { useEffect, type RefObject } from 'react'
import { Globe, Instagram, Link2, BedDouble, MessageCircle, Users } from 'lucide-react'
import type { Lead, StatusSite, StatusContato, Responsavel } from '../../../api/lead.api'

export const SITE_LABEL: Record<StatusSite, string> = {
  sem_site: 'Sem site no Google',
  so_instagram: 'Só Instagram',
  so_facebook: 'Só Facebook',
  link_bio: 'Só link na bio',
  so_ota: 'Só Booking/Airbnb',
  site_proprio: 'Site próprio',
  fora_do_ar: 'Site fora do ar',
  sem_https: 'Sem HTTPS',
  certificado_invalido: 'Problema no certificado',
  verificar: 'Verificar',
}

// Pill de presença digital. Sem site (laranja) é o lead mais quente; Site próprio (cinza) o menos interessante.
export const SITE_PILL: Record<StatusSite, string> = {
  sem_site: 'bg-tone-orange-solid/15 text-tone-orange-fg',
  so_instagram: 'bg-tone-purple-solid/15 text-tone-purple-fg',
  so_facebook: 'bg-tone-indigo-solid/15 text-tone-indigo-fg',
  link_bio: 'bg-tone-sky-solid/15 text-tone-sky-fg',
  so_ota: 'bg-tone-blue-solid/15 text-tone-blue-fg',
  site_proprio: 'bg-tone-gray-solid/15 text-fg-muted',
  fora_do_ar: 'bg-tone-red-solid/15 text-tone-red-fg',
  sem_https: 'bg-tone-amber-solid/15 text-tone-amber-fg',
  certificado_invalido: 'bg-tone-amber-solid/15 text-tone-amber-fg',
  verificar: 'bg-tone-slate-solid/15 text-tone-slate-fg',
}
export const SITE_DOT: Record<StatusSite, string> = {
  sem_site: 'bg-tone-orange-solid',
  so_instagram: 'bg-tone-purple-solid',
  so_facebook: 'bg-tone-indigo-solid',
  link_bio: 'bg-tone-sky-solid',
  so_ota: 'bg-tone-blue-solid',
  site_proprio: 'bg-tone-gray-solid',
  fora_do_ar: 'bg-tone-red-solid',
  sem_https: 'bg-tone-amber-solid',
  certificado_invalido: 'bg-tone-amber-solid',
  verificar: 'bg-tone-slate-solid',
}

// Fundo do card de métrica ativo, no tom do próprio status.
export const SITE_TINT: Record<StatusSite | 'all', string> = {
  all: 'bg-fg/[0.05]',
  sem_site: 'bg-tone-orange-solid/[0.09]',
  so_instagram: 'bg-tone-purple-solid/[0.09]',
  so_facebook: 'bg-tone-indigo-solid/[0.09]',
  link_bio: 'bg-tone-sky-solid/[0.09]',
  so_ota: 'bg-tone-blue-solid/[0.09]',
  site_proprio: 'bg-tone-gray-solid/[0.09]',
  fora_do_ar: 'bg-tone-red-solid/[0.09]',
  sem_https: 'bg-tone-amber-solid/[0.09]',
  certificado_invalido: 'bg-tone-amber-solid/[0.09]',
  verificar: 'bg-tone-slate-solid/[0.09]',
}

// "sem_site" com site próprio já achado e confirmado na busca (foundWebsite):
// não é o mesmo lead frio de "sem site nenhum" — cor própria (teal) pra dar
// pra diferenciar só de bater o olho, sem precisar ler a linha pequena embaixo.
export function isSiteAchadoForaDoGoogle(l: { statusSite: StatusSite; foundWebsite: string | null; foundWebsiteVerificar: boolean; foundSiteStatus: string | null }): boolean {
  return l.statusSite === 'sem_site' && !!l.foundWebsite && !l.foundWebsiteVerificar && l.foundSiteStatus === 'ok'
}

const SITE_ACHADO_LABEL = 'Site achado (fora do Google)'
const SITE_ACHADO_PILL = 'bg-tone-pink-solid/15 text-tone-pink-fg'
const SITE_ACHADO_DOT = 'bg-tone-pink-solid'

export function SitePill({ status, className, reason, foundWebsite, foundWebsiteVerificar, foundSiteStatus }: {
  status: StatusSite
  className?: string
  reason?: string | null
  foundWebsite?: string | null
  foundWebsiteVerificar?: boolean
  foundSiteStatus?: string | null
}) {
  const achado = isSiteAchadoForaDoGoogle({ statusSite: status, foundWebsite: foundWebsite ?? null, foundWebsiteVerificar: !!foundWebsiteVerificar, foundSiteStatus: foundSiteStatus ?? null })
  return (
    <span title={reason ?? undefined} className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium rounded-full pl-2 pr-2.5 py-1 ${achado ? SITE_ACHADO_PILL : SITE_PILL[status]} ${className ?? ''}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${achado ? SITE_ACHADO_DOT : SITE_DOT[status]}`} />
      {achado ? SITE_ACHADO_LABEL : SITE_LABEL[status]}
    </span>
  )
}

export const SITE_OPTIONS: StatusSite[] = ['sem_site', 'so_instagram', 'so_facebook', 'link_bio', 'so_ota', 'fora_do_ar', 'sem_https', 'certificado_invalido', 'verificar', 'site_proprio']
export const SITE_FILTER_DEFAULT: StatusSite[] = ['sem_site', 'so_instagram', 'so_facebook', 'link_bio', 'so_ota', 'fora_do_ar', 'sem_https', 'certificado_invalido']

export type Ordem = 'prioridade' | 'nota' | 'avaliacoes' | 'nome'
export const ORDEM_LABEL: Record<Ordem, string> = { prioridade: 'Prioridade', nota: 'Nota', avaliacoes: 'Avaliações', nome: 'Nome' }

export function compareByOrdem(ordem: Ordem, a: Lead, b: Lead): number {
  if (ordem === 'nota') return (b.avaliacao ?? 0) - (a.avaliacao ?? 0)
  if (ordem === 'avaliacoes') return (b.numAvaliacoes ?? 0) - (a.numAvaliacoes ?? 0)
  if (ordem === 'nome') return a.arenaName.localeCompare(b.arenaName, 'pt-BR')
  return b.leadScore - a.leadScore
}

export function hostLabel(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url }
}

export const CONTATO_LABEL: Record<StatusContato, string> = {
  nao_contatado: 'Não contatado', contato_1: 'Contato 1', contato_2: 'Contato 2', contato_3: 'Contato 3', sem_retorno: 'Sem retorno',
  negociando: 'Negociando', fechado: 'Fechado', recusado: 'Recusado',
}
export const CONTATO_COLOR: Record<StatusContato, string> = {
  nao_contatado: 'bg-tone-gray-solid/15 text-fg-muted',
  contato_1: 'bg-tone-sky-solid/15 text-tone-sky-fg',
  contato_2: 'bg-tone-indigo-solid/15 text-tone-indigo-fg',
  contato_3: 'bg-tone-purple-solid/15 text-tone-purple-fg',
  sem_retorno: 'bg-tone-slate-solid/15 text-tone-slate-fg',
  negociando: 'bg-tone-blue-solid/15 text-tone-blue-fg',
  fechado: 'bg-tone-green-solid/15 text-tone-green-fg',
  recusado: 'bg-tone-red-solid/15 text-tone-red-fg',
}
export const CONTATO_OPTIONS: StatusContato[] = ['nao_contatado', 'contato_1', 'contato_2', 'contato_3', 'sem_retorno', 'negociando', 'fechado', 'recusado']
export const RESPONSAVEL_OPTIONS: Responsavel[] = ['Max', 'Jean']
export const NOTA_OPTIONS = [3, 3.5, 4, 4.5]
export const PAGE_SIZES = [25, 50, 100, 200]

export const selectClass = 'text-sm rounded-xl border border-border bg-surface text-fg px-3 py-2 outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 dark:focus:ring-orange-900/30'
export const inputClass = 'w-full text-sm rounded-xl border border-border bg-surface text-fg placeholder:text-fg-muted px-3 py-2.5 outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 dark:focus:ring-orange-900/30'
export const compactSelectClass = 'text-xs rounded-lg border border-border bg-surface text-fg px-2 py-1 outline-none cursor-pointer focus:border-orange-400'
export const menuClass = 'absolute z-30 mt-1.5 min-w-[11rem] rounded-xl border border-border bg-surface shadow-lg py-1'
export const menuItemClass = 'flex w-full items-center gap-2 px-3 py-2 text-sm text-left text-fg hover:bg-surface-hover disabled:opacity-40'

export interface Filters {
  estado: string
  cidade: string
  contato: StatusContato | ''
  responsavel: Responsavel | 'nenhum' | ''
  notaMin: string
  avalMin: string
  avalMax: string
  soCelular: boolean
  semSiteNenhum: boolean
}
export const EMPTY_FILTERS: Filters = { estado: '', cidade: '', contato: '', responsavel: '', notaMin: '', avalMin: '', avalMax: '', soCelular: false, semSiteNenhum: false }

// Selo de leads com o mesmo telefone (provável mesmo dono); os outros nomes ficam no tooltip.
export function OwnerGroupBadge({ lead, className }: { lead: Lead; className?: string }) {
  const n = lead.ownerGroupSize ?? 1
  if (n < 2) return null
  const outros = lead.ownerGroupNames ?? []
  return (
    <span title={outros.length ? `Também: ${outros.join(', ')}` : undefined}
      className={`inline-flex items-center gap-1 rounded-full bg-tone-purple-solid/15 text-tone-purple-solid dark:text-tone-purple-fg text-[11px] font-medium px-2 py-0.5 ${className ?? ''}`}>
      <Users size={11} className="shrink-0" />Mesmo dono de {n} negócios
    </span>
  )
}

export function instagramLabel(url: string): string {
  const m = url.match(/instagram\.com\/([^/?#]+)/i)
  return m ? `@${m[1]}` : url
}

// Dígitos do número pro wa.me: E.164 quando existe (funciona em qualquer país); senão assume Brasil.
export function whatsappDigits(lead: Lead): string | null {
  if (lead.phoneE164) return lead.phoneE164.replace(/\D/g, '')
  if (!lead.whatsapp) return null
  const d = lead.whatsapp.replace(/\D/g, '')
  if (d.length < 10) return null
  return d.startsWith('55') && d.length >= 12 ? d : `55${d}`
}

// Celular por regra do país (BR: 9º dígito; AR: +54 9...) vem do backend; sem isso, heurística brasileira.
export function isMobilePhone(lead: Lead): boolean {
  if (lead.phoneMobile != null) return lead.phoneMobile
  const d = (lead.whatsapp ?? '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')
  return d.length === 11 && d[2] === '9'
}

// Bandeira (emoji) a partir do código do país: BR -> 🇧🇷. Brasil não precisa de destaque.
export function countryFlag(code: string | null): string | null {
  if (!code || code === 'BR' || !/^[A-Z]{2}$/.test(code)) return null
  return String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65))
}

export function whatsappLink(lead: Lead): string | null {
  const digits = whatsappDigits(lead)
  if (!digits) return null
  const msg = `Olá! Encontrei a ${lead.arenaName} no Google e queria conversar rapidinho sobre a presença digital de vocês. Posso falar com o responsável?`
  return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`
}

export interface LeadLink { key: string; label: string; href: string; Icon: typeof Globe }

// Links de contato do lead: só os que existem. WhatsApp usa o telefone do Maps.
export function leadLinks(lead: Lead): LeadLink[] {
  const found = lead.linksEncontrados ?? {}
  const out: LeadLink[] = []
  const wa = whatsappLink(lead)
  if (wa) out.push({ key: 'whatsapp', label: 'WhatsApp', href: wa, Icon: MessageCircle })
  const insta = lead.instagramHandle ? `https://instagram.com/${lead.instagramHandle}` : (found.instagram ?? lead.instagram)
  if (insta) out.push({ key: 'instagram', label: 'Instagram', href: /^https?:\/\//i.test(insta) ? insta : `https://${insta}`, Icon: Instagram })
  if (found.linktree) out.push({ key: 'linktree', label: 'Linktree', href: found.linktree, Icon: Link2 })
  if (found.booking) out.push({ key: 'booking', label: 'Booking', href: found.booking, Icon: BedDouble })
  return out
}

export function useClickOutside(ref: RefObject<HTMLElement | null>, onOutside: () => void, active: boolean) {
  useEffect(() => {
    if (!active) return
    const handler = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onOutside() }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [ref, onOutside, active])
}

// @ do Instagram (clicável) e site achado via busca/link na bio, sob a pill de presença digital.
export function SiteExtras({ lead, className }: { lead: Lead; className?: string }) {
  const found = lead.foundWebsite
  // Site cadastrado no Google mas com problema: mostra o domínio pra dar pra abrir e conferir.
  const googleSiteRaw = (lead.statusSite === 'sem_https' || lead.statusSite === 'fora_do_ar' || lead.statusSite === 'certificado_invalido') ? (lead.siteUrl ?? lead.website) : null
  // foundWebsite igual ao site do Google: mostra uma vez só (a linha do achado carrega o aviso de saúde).
  const googleSite = googleSiteRaw && found && hostLabel(googleSiteRaw).replace(/^www\./, '') === hostLabel(found).replace(/^www\./, '') ? null : googleSiteRaw
  if (!lead.instagramHandle && !found && !googleSite) return null
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation()
  const health = lead.foundSiteStatus && lead.foundSiteStatus !== 'ok'
    ? ({ fora_do_ar: 'fora do ar', sem_https: 'sem HTTPS', dominio_parado: 'domínio parado', certificado_invalido: 'problema no certificado' } as const)[lead.foundSiteStatus]
    : null
  return (
    <div className={`flex flex-col gap-0.5 text-xs min-w-0 ${className ?? ''}`}>
      {lead.instagramHandle && (
        <a href={`https://instagram.com/${lead.instagramHandle}`} target="_blank" rel="noreferrer" onClick={stop}
          className="inline-flex items-center gap-1 text-tone-purple-solid dark:text-tone-purple-fg hover:underline truncate">
          <Instagram size={11} className="shrink-0" />@{lead.instagramHandle}
          {lead.instagramVerificar && <span className="shrink-0 text-tone-amber-fg">(possível @, confirmar)</span>}
        </a>
      )}
      {googleSite && (
        <a href={/^https?:\/\//i.test(googleSite) ? googleSite : `http://${googleSite}`} target="_blank" rel="noreferrer" onClick={stop} title={googleSite}
          className="inline-flex items-center gap-1 min-w-0 text-fg-muted hover:text-fg hover:underline">
          <Globe size={11} className="shrink-0" />
          <span className="truncate">{hostLabel(googleSite)}</span>
        </a>
      )}
      {found && (
        <>
          <a href={found} target="_blank" rel="noreferrer" onClick={stop} title={found}
            className="inline-flex items-center gap-1 min-w-0 text-fg-muted hover:text-fg hover:underline">
            <Globe size={11} className="shrink-0" />
            <span className="truncate">{hostLabel(found)}</span>
          </a>
          <span className="truncate text-fg-muted/80" title={lead.foundSiteCheckReason ?? found}>
            {lead.foundWebsiteVerificar ? 'possível site, confirmar' : lead.foundWebsiteSource === 'link_na_bio' ? 'via link na bio' : 'não cadastrado no Google'}{health ? `, ${health}` : ''}
          </span>
        </>
      )}
    </div>
  )
}

export function normalizeSearch(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/** Destaca o trecho de `text` que bate com `query` (sem acento, sem caixa). */
export function Highlight({ text, query }: { text: string; query: string }) {
  const q = normalizeSearch(query.trim())
  if (!q) return <>{text}</>
  // Normaliza char a char pra manter os índices alinhados com o texto original.
  let norm = ''
  const map: number[] = []
  for (let i = 0; i < text.length; i++) {
    const n = normalizeSearch(text[i])
    for (let k = 0; k < n.length; k++) { norm += n[k]; map.push(i) }
  }
  const at = norm.indexOf(q)
  if (at < 0) return <>{text}</>
  const start = map[at]
  const end = map[at + q.length - 1] + 1
  return (
    <>
      {text.slice(0, start)}
      <mark className="bg-orange-200 dark:bg-orange-500/30 text-inherit rounded-sm px-0.5">{text.slice(start, end)}</mark>
      {text.slice(end)}
    </>
  )
}
