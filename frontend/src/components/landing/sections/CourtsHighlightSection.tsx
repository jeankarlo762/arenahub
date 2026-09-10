import { MapPin, ImageOff } from 'lucide-react'
import { courtPhotoUrl } from '../../../api/courts.api'
import { EyebrowLabel } from './EyebrowLabel'
import type { LandingSectionsContent } from './types'

export function CourtsHighlightSection({ content }: { content: LandingSectionsContent }) {
  if (!content.showCourtsHighlight || content.courts.length === 0) return null
  const accent = content.themeColor || '#f97316'

  return (
    <section className="w-full">
      <div className="max-w-5xl mx-auto py-16 px-4">
        <EyebrowLabel color={accent}>Escolha seu esporte</EyebrowLabel>
        <h2 className="text-3xl font-extrabold text-gray-900 dark:text-gray-50 mb-8 uppercase">Nossas quadras</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {content.courts.map((court) => {
            const Card = content.ctaUrl ? 'a' : 'div'
            return (
              <Card
                key={court.id}
                {...(content.ctaUrl ? { href: `${content.ctaUrl}?court=${court.id}`, target: '_blank', rel: 'noreferrer' } : {})}
                className="rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden bg-white dark:bg-gray-900 hover:shadow-lg hover:-translate-y-0.5 transition-all block"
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
                      className="absolute top-2 right-2 text-xs font-bold text-white px-2.5 py-1 rounded-full shadow-sm"
                      style={{ background: accent }}
                    >
                      R$ {Number(court.pricePerSlot).toFixed(2).replace('.', ',')}/h
                    </span>
                  )}
                </div>
                <div className="p-4">
                  <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{court.name}</p>
                  <p className="text-xs font-medium uppercase tracking-wide mt-0.5" style={{ color: accent }}>
                    <MapPin size={11} className="inline -mt-0.5 mr-1" />{court.type}
                  </p>
                  {court.description && (
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1.5 leading-relaxed">{court.description}</p>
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
