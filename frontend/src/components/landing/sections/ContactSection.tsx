import { MapPin, Phone, Mail, Instagram, MessageCircle } from 'lucide-react'
import { whatsappLink } from './utils'
import { DEEP_SHADE } from './HeroSection'
import type { LandingBusinessHoursPreview, LandingSectionsContent } from './types'

// Dia da semana no padrão Date.getDay() (0 = domingo), mesmo usado em
// EstablishmentTab.tsx e no backend (business-hours.service.ts).
const DAY_LABELS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']

// Agrupa dias consecutivos com o mesmo horário (ex: "Segunda a sexta —
// 7h às 23h"), igual à referência visual, em vez de listar os 7 dias soltos.
function groupBusinessHours(hours: LandingBusinessHoursPreview[]): { label: string; value: string }[] {
  if (hours.length === 0) return []
  // Semana visual começa na segunda (1) e termina no domingo (0..6 -> 1..6,0)
  const order = [1, 2, 3, 4, 5, 6, 0]
  const byDay = new Map(hours.map((h) => [h.dayOfWeek, h]))
  const fmt = (h: LandingBusinessHoursPreview) => (h.active ? `${h.openTime} às ${h.closeTime}` : 'Fechado')

  const groups: { days: number[]; value: string }[] = []
  for (const day of order) {
    const h = byDay.get(day)
    if (!h) continue
    const value = fmt(h)
    const last = groups[groups.length - 1]
    if (last && last.value === value) last.days.push(day)
    else groups.push({ days: [day], value })
  }

  return groups.map((g) => {
    const label = g.days.length > 1
      ? `${DAY_LABELS[g.days[0]]} a ${DAY_LABELS[g.days[g.days.length - 1]]}`
      : DAY_LABELS[g.days[0]]
    return { label, value: g.value }
  })
}

export function ContactSection({ content }: { content: LandingSectionsContent }) {
  const accent = content.themeColor || '#f97316'
  const rows = [
    content.whatsapp && { icon: MessageCircle, label: content.whatsapp, href: whatsappLink(content.whatsapp) },
    content.address && { icon: MapPin, label: content.address },
    content.contactPhone && { icon: Phone, label: content.contactPhone },
    content.contactEmail && { icon: Mail, label: content.contactEmail },
    content.instagram && { icon: Instagram, label: content.instagram, href: `https://instagram.com/${content.instagram.replace('@', '')}` },
  ].filter(Boolean) as { icon: typeof MapPin; label: string; href?: string }[]

  const hours = groupBusinessHours(content.businessHours)

  if (rows.length === 0) return null

  return (
    <section className="w-full" style={{ background: DEEP_SHADE }}>
      <div className={`mx-auto py-24 px-4 ${hours.length > 0 ? 'max-w-3xl' : 'max-w-2xl'}`}>
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest mb-2" style={{ color: '#e0a04a' }}>
          <svg width="8" height="8" viewBox="0 0 10 10" fill="none" aria-hidden="true">
            <path d="M5 0L10 10H0L5 0Z" fill="#e0a04a" />
          </svg>
          Vem jogar
        </p>
        <h2 className="text-3xl sm:text-4xl text-white mb-10 uppercase">Contato</h2>
        <div className={hours.length > 0 ? 'grid sm:grid-cols-[1.1fr_.9fr] gap-10 items-start' : undefined}>
          <div className="flex flex-col gap-4">
            {rows.map((row, i) => {
              const inner = (
                <>
                  <span className="w-11 h-11 rounded-full flex items-center justify-center shrink-0" style={{ background: `${accent}29`, color: accent }}>
                    <row.icon size={17} />
                  </span>
                  <span className="text-sm text-white/85">{row.label}</span>
                </>
              )
              return row.href ? (
                <a key={i} href={row.href} target="_blank" rel="noreferrer" className="flex items-center gap-3 hover:opacity-80 transition-opacity">
                  {inner}
                </a>
              ) : (
                <div key={i} className="flex items-center gap-3">{inner}</div>
              )
            })}
          </div>
          {hours.length > 0 && (
            <div className="rounded-2xl p-7" style={{ background: 'var(--lp-verde-2)' }}>
              <h3 className="text-base font-semibold mb-4" style={{ color: '#e0a04a' }}>Horários</h3>
              <dl className="grid gap-2.5 text-sm">
                {hours.map((h) => (
                  <div key={h.label} className="flex items-baseline justify-between gap-4">
                    <dt className="text-white/60">{h.label}</dt>
                    <dd className="font-medium text-white text-right">{h.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>
        <div className="mt-16 pt-6 flex justify-between gap-3 flex-wrap text-xs text-white/50" style={{ borderTop: '1px solid rgba(243,236,224,.16)' }}>
          <span>{content.tenantName}</span>
          <span>Esporte, amizade e bem-estar</span>
        </div>
      </div>
    </section>
  )
}
