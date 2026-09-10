import { Fragment } from 'react'
import { MapPin, Phone, Mail, Instagram, MessageCircle } from 'lucide-react'
import { whatsappLink } from './utils'
import { DEEP_SHADE } from './HeroSection'
import { TriIcon } from './TriIcon'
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
    <section className="w-full" style={{ background: DEEP_SHADE, padding: '6rem 0 4.5rem' }}>
      <div className="mx-auto" style={{ width: 'min(1180px, 90vw)' }}>
        <p
          className="flex items-center uppercase"
          style={{ color: accent, gap: '.5rem', fontSize: '.82rem', fontWeight: 600, letterSpacing: '.18em', marginBottom: '.5rem' }}
        >
          <TriIcon color={accent} />
          Vem jogar
        </p>
        <h2 className="text-white uppercase" style={{ fontSize: 'clamp(2rem,4.4vw,3.4rem)' }}>Contato</h2>
        <div
          className="grid sm:grid-cols-[1.1fr_.9fr] items-start"
          style={{ gap: '4rem', marginTop: '2.5rem' }}
        >
          <ul className="grid" style={{ gap: '1.4rem', margin: 0, padding: 0, listStyle: 'none' }}>
            {rows.map((row, i) => {
              const inner = (
                <>
                  <span
                    className="rounded-full flex items-center justify-center shrink-0"
                    style={{ width: '44px', height: '44px', background: `${accent}29`, color: accent }}
                  >
                    <row.icon size={19} />
                  </span>
                  <span style={{ color: 'inherit' }}>{row.label}</span>
                </>
              )
              return (
                <li key={i} className="flex items-center" style={{ gap: '1rem', color: '#f3ece0' }}>
                  {row.href ? (
                    <a href={row.href} target="_blank" rel="noreferrer" className="flex items-center hover:opacity-80 transition-opacity" style={{ gap: '1rem', color: 'inherit', textDecoration: 'none' }}>
                      {inner}
                    </a>
                  ) : inner}
                </li>
              )
            })}
          </ul>
          {hours.length > 0 && (
            <div style={{ background: 'var(--lp-verde-2)', borderRadius: '18px', padding: '1.8rem' }}>
              <h3 style={{ fontSize: '1.15rem', color: accent, marginBottom: '1rem' }}>Horários</h3>
              <dl className="grid" style={{ gridTemplateColumns: 'auto 1fr', gap: '.6rem 1.4rem', fontSize: '.98rem', margin: 0 }}>
                {hours.map((h) => (
                  <Fragment key={h.label}>
                    <dt style={{ color: 'rgba(243,236,224,.7)', margin: 0 }}>{h.label}</dt>
                    <dd style={{ margin: 0, textAlign: 'right', fontWeight: 500, color: '#f3ece0' }}>{h.value}</dd>
                  </Fragment>
                ))}
              </dl>
            </div>
          )}
        </div>
        <div
          className="flex justify-between flex-wrap"
          style={{ marginTop: '4rem', paddingTop: '1.6rem', borderTop: '1px solid rgba(243,236,224,.16)', gap: '1rem', fontSize: '.88rem', color: 'rgba(243,236,224,.6)' }}
        >
          <span>{content.tenantName}</span>
          <span>Esporte, amizade e bem-estar</span>
        </div>
      </div>
    </section>
  )
}
