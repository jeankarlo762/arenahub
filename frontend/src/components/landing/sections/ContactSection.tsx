import { MapPin, Phone, Mail, Instagram, MessageCircle } from 'lucide-react'
import { whatsappLink } from './utils'
import { DEEP_SHADE } from './HeroSection'
import type { LandingSectionsContent } from './types'

export function ContactSection({ content }: { content: LandingSectionsContent }) {
  const accent = content.themeColor || '#f97316'
  const rows = [
    content.whatsapp && { icon: MessageCircle, label: content.whatsapp, href: whatsappLink(content.whatsapp) },
    content.address && { icon: MapPin, label: content.address },
    content.contactPhone && { icon: Phone, label: content.contactPhone },
    content.contactEmail && { icon: Mail, label: content.contactEmail },
    content.instagram && { icon: Instagram, label: content.instagram, href: `https://instagram.com/${content.instagram.replace('@', '')}` },
  ].filter(Boolean) as { icon: typeof MapPin; label: string; href?: string }[]

  if (rows.length === 0) return null

  return (
    <section className="w-full" style={{ background: DEEP_SHADE }}>
      <div className="max-w-2xl mx-auto py-24 px-4">
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest mb-2" style={{ color: '#e0a04a' }}>
          <svg width="8" height="8" viewBox="0 0 10 10" fill="none" aria-hidden="true">
            <path d="M5 0L10 10H0L5 0Z" fill="#e0a04a" />
          </svg>
          Vem jogar
        </p>
        <h2 className="text-3xl sm:text-4xl text-white mb-10 uppercase">Contato</h2>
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
        <div className="mt-16 pt-6 flex justify-between gap-3 flex-wrap text-xs text-white/50" style={{ borderTop: '1px solid rgba(243,236,224,.16)' }}>
          <span>{content.tenantName}</span>
          <span>Esporte, amizade e bem-estar</span>
        </div>
      </div>
    </section>
  )
}
