import { MapPin, Phone, Mail, Instagram } from 'lucide-react'
import type { LandingSectionsContent } from './types'

export function ContactSection({ content }: { content: LandingSectionsContent }) {
  const rows = [
    content.address && { icon: MapPin, label: content.address },
    content.contactPhone && { icon: Phone, label: content.contactPhone },
    content.contactEmail && { icon: Mail, label: content.contactEmail },
    content.instagram && { icon: Instagram, label: content.instagram, href: `https://instagram.com/${content.instagram.replace('@', '')}` },
  ].filter(Boolean) as { icon: typeof MapPin; label: string; href?: string }[]

  if (rows.length === 0) return null

  return (
    <section className="max-w-2xl mx-auto py-10 px-4">
      <h2 className="text-xl font-bold text-gray-900 dark:text-gray-50 mb-4">Contato</h2>
      <div className="flex flex-col gap-2">
        {rows.map((row, i) => (
          <div key={i} className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
            <row.icon size={14} className="text-gray-400 shrink-0" />
            {row.href
              ? <a href={row.href} target="_blank" rel="noreferrer" className="hover:underline">{row.label}</a>
              : <span>{row.label}</span>}
          </div>
        ))}
      </div>
    </section>
  )
}
