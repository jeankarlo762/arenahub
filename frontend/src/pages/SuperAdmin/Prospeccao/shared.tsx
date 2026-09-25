import { useEffect, type RefObject } from 'react'
import { Globe, Instagram, Link2, BedDouble, MessageCircle } from 'lucide-react'
import type { Lead, StatusSite, StatusContato, Responsavel } from '../../../api/lead.api'

export const SITE_LABEL: Record<StatusSite, string> = {
  sem_site: 'Sem site',
  so_redes: 'Só redes',
  so_plataforma: 'Só plataforma',
  site_quebrado: 'Site quebrado',
  site_proprio: 'Site próprio',
  verificar: 'Verificar',
}

// Pill de presença digital: bolinha + texto na cor do status, fundo tingido (~15%).
// Sem site (laranja) é o lead mais quente; Site próprio (cinza) o menos interessante.
export const SITE_PILL: Record<StatusSite, string> = {
  sem_site: 'bg-tone-orange-solid/15 text-tone-orange-fg',
  so_redes: 'bg-tone-purple-solid/15 text-tone-purple-fg',
  so_plataforma: 'bg-tone-blue-solid/15 text-tone-blue-fg',
  site_quebrado: 'bg-tone-red-solid/15 text-tone-red-fg',
  site_proprio: 'bg-tone-gray-solid/15 text-fg-muted',
  verificar: 'bg-tone-amber-solid/15 text-tone-amber-fg',
}
export const SITE_DOT: Record<StatusSite, string> = {
  sem_site: 'bg-tone-orange-solid',
  so_redes: 'bg-tone-purple-solid',
  so_plataforma: 'bg-tone-blue-solid',
  site_quebrado: 'bg-tone-red-solid',
  site_proprio: 'bg-tone-gray-solid',
  verificar: 'bg-tone-amber-solid',
}

// Fundo do card de métrica ativo, no tom do próprio status.
export const SITE_TINT: Record<StatusSite | 'all', string> = {
  all: 'bg-fg/[0.05]',
  sem_site: 'bg-tone-orange-solid/[0.09]',
  so_redes: 'bg-tone-purple-solid/[0.09]',
  so_plataforma: 'bg-tone-blue-solid/[0.09]',
  site_quebrado: 'bg-tone-red-solid/[0.09]',
  site_proprio: 'bg-tone-gray-solid/[0.09]',
  verificar: 'bg-tone-amber-solid/[0.09]',
}

export function SitePill({ status, className }: { status: StatusSite; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium rounded-full pl-2 pr-2.5 py-1 ${SITE_PILL[status]} ${className ?? ''}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${SITE_DOT[status]}`} />
      {SITE_LABEL[status]}
    </span>
  )
}

export const SITE_OPTIONS: StatusSite[] = ['sem_site', 'so_redes', 'so_plataforma', 'site_quebrado', 'verificar', 'site_proprio']
export const SITE_FILTER_DEFAULT: StatusSite[] = ['sem_site', 'so_redes', 'so_plataforma', 'site_quebrado']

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
  cidade: string
  contato: StatusContato | ''
  responsavel: Responsavel | 'nenhum' | ''
  notaMin: string
  avalMin: string
  avalMax: string
}
export const EMPTY_FILTERS: Filters = { cidade: '', contato: '', responsavel: '', notaMin: '', avalMin: '', avalMax: '' }

export function instagramLabel(url: string): string {
  const m = url.match(/instagram\.com\/([^/?#]+)/i)
  return m ? `@${m[1]}` : url
}

export function whatsappLink(lead: Lead): string | null {
  if (!lead.whatsapp) return null
  const digits = lead.whatsapp.replace(/\D/g, '')
  if (!digits) return null
  const msg = `Olá! Encontrei a ${lead.arenaName} no Google e queria conversar rapidinho sobre a presença digital de vocês. Posso falar com o responsável?`
  return `https://wa.me/${digits.startsWith('55') ? digits : `55${digits}`}?text=${encodeURIComponent(msg)}`
}

export interface LeadLink { key: string; label: string; href: string; Icon: typeof Globe }

// Links de contato do lead: só os que existem. WhatsApp usa o telefone do Maps.
export function leadLinks(lead: Lead): LeadLink[] {
  const found = lead.linksEncontrados ?? {}
  const out: LeadLink[] = []
  const wa = whatsappLink(lead)
  if (wa) out.push({ key: 'whatsapp', label: 'WhatsApp', href: wa, Icon: MessageCircle })
  const insta = found.instagram ?? lead.instagram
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
