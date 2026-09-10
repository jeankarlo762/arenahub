import { MapPin, ImageOff } from 'lucide-react'
import { courtPhotoUrl } from '../../../api/courts.api'
import { EyebrowLabel } from './EyebrowLabel'
import type { LandingSectionsContent } from './types'

export function CourtsHighlightSection({ content }: { content: LandingSectionsContent }) {
  if (!content.showCourtsHighlight || content.courts.length === 0) return null
  const accent = content.themeColor || '#f97316'

  return (
    <section className="w-full" style={{ background: 'var(--lp-creme-2)' }}>
      <div className="mx-auto py-24" style={{ width: 'min(1180px, 90vw)' }}>
        <EyebrowLabel color={accent}>Escolha seu esporte</EyebrowLabel>
        <h2 className="uppercase" style={{ color: 'var(--lp-tinta)', fontSize: 'clamp(2rem,4.4vw,3.4rem)' }}>Nossas quadras</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" style={{ gap: '1.6rem', marginTop: '3rem' }}>
          {content.courts.map((court) => {
            const Card = content.ctaUrl ? 'a' : 'div'
            return (
              <Card
                key={court.id}
                {...(content.ctaUrl ? { href: `${content.ctaUrl}?court=${court.id}`, target: '_blank', rel: 'noreferrer' } : {})}
                className="overflow-hidden flex flex-col hover:-translate-y-1.5 transition-transform block"
                style={{ borderRadius: '20px', background: 'var(--lp-card)', border: '1px solid var(--lp-linha)', boxShadow: 'var(--lp-sombra)' }}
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
                      className="absolute text-white"
                      style={{ top: '1rem', right: '1rem', background: accent, fontWeight: 600, fontSize: '.92rem', padding: '.4rem 1rem', borderRadius: '999px' }}
                    >
                      R$ {Number(court.pricePerSlot).toFixed(2).replace('.', ',')}/h
                    </span>
                  )}
                </div>
                <div style={{ padding: '1.5rem' }}>
                  <p className="font-semibold" style={{ color: 'var(--lp-tinta)', fontSize: '1.24rem' }}>{court.name}</p>
                  <p
                    className="flex items-center uppercase"
                    style={{ color: accent, gap: '.4rem', margin: '.5rem 0 .8rem', fontSize: '.78rem', fontWeight: 600, letterSpacing: '.14em' }}
                  >
                    <MapPin size={14} />{court.type}
                  </p>
                  {court.description && (
                    <p style={{ color: 'var(--lp-tinta-suave)', fontSize: '.98rem' }}>{court.description}</p>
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
