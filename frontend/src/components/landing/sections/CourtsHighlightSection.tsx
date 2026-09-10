import { MapPin, ImageOff } from 'lucide-react'
import { courtPhotoUrl } from '../../../api/courts.api'
import { EyebrowLabel } from './EyebrowLabel'
import type { LandingSectionsContent } from './types'

export function CourtsHighlightSection({ content }: { content: LandingSectionsContent }) {
  if (!content.showCourtsHighlight || content.courts.length === 0) return null
  const accent = content.themeColor || '#f97316'

  return (
    <section className="w-full" style={{ background: 'var(--lp-creme-2)' }}>
      <div className="max-w-5xl mx-auto py-24 px-4">
        <EyebrowLabel color={accent}>Escolha seu esporte</EyebrowLabel>
        <h2 className="text-3xl sm:text-4xl mb-10 uppercase" style={{ color: 'var(--lp-tinta)' }}>Nossas quadras</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {content.courts.map((court) => {
            const Card = content.ctaUrl ? 'a' : 'div'
            return (
              <Card
                key={court.id}
                {...(content.ctaUrl ? { href: `${content.ctaUrl}?court=${court.id}`, target: '_blank', rel: 'noreferrer' } : {})}
                className="rounded-[20px] overflow-hidden flex flex-col hover:-translate-y-1.5 transition-transform block"
                style={{ background: 'var(--lp-card)', border: '1px solid var(--lp-linha)', boxShadow: 'var(--lp-sombra)' }}
              >
                <div className="relative aspect-[4/3] bg-gray-100 dark:bg-gray-800 overflow-hidden">
                  {court.photoId ? (
                    <img src={courtPhotoUrl(court.photoId)} alt={court.name} className="w-full h-full object-cover" />
                  ) : (
                    <div
                      className="w-full h-full flex flex-col items-center justify-center gap-1.5"
                      style={{
                        backgroundImage: `repeating-linear-gradient(135deg, ${accent}14, ${accent}14 10px, transparent 10px, transparent 20px)`,
                      }}
                    >
                      <ImageOff size={20} style={{ color: `${accent}88` }} />
                      <span className="text-[11px] font-medium" style={{ color: `${accent}88` }}>Foto em breve</span>
                    </div>
                  )}
                  {court.pricePerSlot != null && !Number.isNaN(Number(court.pricePerSlot)) && (
                    <span
                      className="absolute top-4 right-4 text-sm font-semibold text-white px-4 py-1.5 rounded-full"
                      style={{ background: accent }}
                    >
                      R$ {Number(court.pricePerSlot).toFixed(2).replace('.', ',')}/h
                    </span>
                  )}
                </div>
                <div className="p-6">
                  <p className="text-lg font-semibold" style={{ color: 'var(--lp-tinta)' }}>{court.name}</p>
                  <p className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide mt-2 mb-2" style={{ color: accent }}>
                    <MapPin size={13} />{court.type}
                  </p>
                  {court.description && (
                    <p className="text-sm leading-relaxed" style={{ color: 'var(--lp-tinta-suave)' }}>{court.description}</p>
                  )}
                </div>
              </Card>
            )
          })}
        </div>
      </div>
    </section>
  )
}
