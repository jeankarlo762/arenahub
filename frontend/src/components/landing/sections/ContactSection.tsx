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
      <div className="max-w-2xl mx-auto py-20 px-4">
        <h2 className="text-3xl font-extrabold text-white mb-8 uppercase">Contato</h2>
        <div className="flex flex-col gap-3">
          {rows.map((row, i) => {
            const inner = (
              <>
                <span className="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style={{ background: `${accent}33`, color: accent }}>
                  <row.icon size={15} />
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
      </div>
    </section>
  )
}
