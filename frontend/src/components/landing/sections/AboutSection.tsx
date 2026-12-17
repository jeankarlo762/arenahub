import { EyebrowLabel } from './EyebrowLabel'
import type { LandingSectionsContent } from './types'
import aboutFallback from '../../../assets/landing/about-fallback.jpg'
import { formatCurrency } from '../../../utils/format'

// Layout de 2 colunas (texto | foto com tira de stat sobreposta), inspirado
// na referência visual da Arena Tribo. Usa a foto dedicada da seção (campo
// "ABOUT" em LandingImagesField) quando a arena subiu uma; sem isso, cai na
// 1ª foto da galeria ou a do Hero antes do fallback ilustrativo genérico. O
// stat sobreposto é real (conta as modalidades cadastradas), não decoração solta.
export function AboutSection({ content }: { content: LandingSectionsContent }) {
  if (!content.aboutText) return null
  const accent = content.themeColor || '#f97316'
  const sportsCount = content.courts.length
  const photo = content.aboutPhotoUrl || content.galleryPhotoUrls[0] || content.heroPhotoUrl || aboutFallback

  const prices = content.courts
    .map((c) => c.pricePerSlot)
    .filter((p): p is number => p != null && !Number.isNaN(Number(p)))
  const minPrice = prices.length > 0 ? Math.min(...prices) : null

  // Só dados reais aqui — nada de nota/avaliação inventada (não existe esse
  // campo no modelo). A tira aceita de 1 a 2 blocos, sem depender de 3 fixos.
  const stats: { value: string; label: string }[] = []
  if (sportsCount > 0) stats.push({ value: String(sportsCount), label: sportsCount === 1 ? 'Modalidade' : 'Modalidades' })
  if (minPrice != null) stats.push({ value: formatCurrency(minPrice), label: 'Por hora' })

  return (
    <section className="w-full" style={{ background: 'var(--lp-creme)' }}>
      <div className="mx-auto py-24 grid md:grid-cols-[1.05fr_.95fr] gap-14 md:gap-16 items-center" style={{ width: 'min(1180px, 90vw)' }}>
        <div>
          <EyebrowLabel color={accent}>Conheça a arena</EyebrowLabel>
          <h2 className="mb-4 uppercase" style={{ color: 'var(--lp-tinta)', fontSize: 'clamp(2rem,4.4vw,3.4rem)' }}>Sobre</h2>
          <p className="text-base whitespace-pre-line leading-relaxed max-w-[56ch]" style={{ color: 'var(--lp-tinta-suave)' }}>
            {content.aboutText}
          </p>
        </div>
        <div className="relative">
          <img
            src={photo}
            alt=""
            className="w-full aspect-[4/3.2] object-cover rounded-[18px]"
            style={{ boxShadow: 'var(--lp-sombra)' }}
          />
          {stats.length > 0 && (
            <div
              className="absolute rounded-2xl overflow-hidden flex"
              style={{ left: '1.2rem', right: '1.2rem', bottom: '-1.6rem', background: 'var(--lp-card)', border: '1px solid var(--lp-linha)', boxShadow: 'var(--lp-sombra)' }}
            >
              {stats.map((s, i) => (
                <div key={s.label} className="flex-1 text-center" style={{ padding: '1rem .6rem', borderLeft: i > 0 ? '1px solid var(--lp-linha)' : undefined }}>
                  <p className="leading-[1.1]" style={{ color: accent, fontFamily: "'Anton', sans-serif", fontSize: '1.7rem' }}>{s.value}</p>
                  <p className="uppercase" style={{ color: 'var(--lp-tinta-suave)', fontSize: '.68rem', fontWeight: 600, letterSpacing: '.1em' }}>
                    {s.label}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
