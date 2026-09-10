import { EyebrowLabel } from './EyebrowLabel'
import type { LandingSectionsContent } from './types'
import aboutFallback from '../../../assets/landing/about-fallback.jpg'

// Layout de 2 colunas (texto | foto com tira de stat sobreposta), inspirado
// na referência visual da Arena Tribo. A foto não tem campo próprio no
// admin, então reaproveita a 1ª foto da galeria ou a do Hero antes de cair
// no fallback ilustrativo — nunca inventa upload novo. O stat sobreposto é
// real (conta as modalidades cadastradas), não decoração solta.
export function AboutSection({ content }: { content: LandingSectionsContent }) {
  if (!content.aboutText) return null
  const accent = content.themeColor || '#f97316'
  const sportsCount = content.courts.length
  const photo = content.galleryPhotoUrls[0] || content.heroPhotoUrl || aboutFallback

  const prices = content.courts
    .map((c) => c.pricePerSlot)
    .filter((p): p is number => p != null && !Number.isNaN(Number(p)))
  const minPrice = prices.length > 0 ? Math.min(...prices) : null

  // Só dados reais aqui — nada de nota/avaliação inventada (não existe esse
  // campo no modelo). A tira aceita de 1 a 2 blocos, sem depender de 3 fixos.
  const stats: { value: string; label: string }[] = []
  if (sportsCount > 0) stats.push({ value: String(sportsCount), label: sportsCount === 1 ? 'Modalidade' : 'Modalidades' })
  if (minPrice != null) stats.push({ value: `R$ ${minPrice % 1 === 0 ? minPrice : minPrice.toFixed(2).replace('.', ',')}`, label: 'Por hora' })

  return (
    <section className="w-full" style={{ background: 'var(--lp-creme)' }}>
      <div className="max-w-5xl mx-auto py-24 px-4 grid md:grid-cols-[1.05fr_.95fr] gap-14 md:gap-16 items-center">
        <div>
          <EyebrowLabel color={accent}>Conheça a arena</EyebrowLabel>
          <h2 className="text-3xl sm:text-4xl mb-4 uppercase" style={{ color: 'var(--lp-tinta)' }}>Sobre</h2>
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
              className="absolute left-5 right-5 -bottom-6 rounded-2xl overflow-hidden flex"
              style={{ background: 'var(--lp-card)', border: '1px solid var(--lp-linha)', boxShadow: 'var(--lp-sombra)' }}
            >
              {stats.map((s, i) => (
                <div key={s.label} className="flex-1 py-4 px-3 text-center" style={i > 0 ? { borderLeft: '1px solid var(--lp-linha)' } : undefined}>
                  <p className="text-2xl leading-none" style={{ color: accent, fontFamily: "'Anton', sans-serif" }}>{s.value}</p>
                  <p className="text-[11px] font-semibold uppercase tracking-widest mt-1" style={{ color: 'var(--lp-tinta-suave)' }}>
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
