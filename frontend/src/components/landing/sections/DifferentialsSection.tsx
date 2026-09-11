import type { LandingSectionsContent } from './types'
import differentialsFallback from '../../../assets/landing/differentials-fallback.jpg'
import { TriIcon } from './TriIcon'

// Bloco sólido na cor da arena (não é mais um tom claro de fundo) — quebra o
// creme repetido das outras seções e dá o contraste forte que faltava. Lista
// editorial em vez de cards numerados 01-06: os itens não têm ordem real,
// então numerar era só decoração — aqui é um marcador triangular (mesma
// forma do EyebrowLabel) + divisória fina, sem fingir sequência. A foto
// vertical usa o campo dedicado ("DIFFERENTIALS" em LandingImagesField)
// quando a arena subiu uma; sem isso, reaproveita galeria/Hero antes de
// cair no fallback ilustrativo (mesma regra da AboutSection).
export function DifferentialsSection({ content }: { content: LandingSectionsContent }) {
  if (content.differentials.length === 0) return null
  const accent = content.themeColor || '#f97316'
  const photo = content.differentialsPhotoUrl || content.galleryPhotoUrls[1] || content.galleryPhotoUrls[0] || content.heroPhotoUrl || differentialsFallback

  return (
    <section className="w-full" style={{ background: accent }}>
      <div className="mx-auto py-24 grid md:grid-cols-[.85fr_1.15fr] gap-14 md:gap-16" style={{ width: 'min(1180px, 90vw)' }}>
        <div className="rounded-[18px] overflow-hidden hidden md:block" style={{ boxShadow: '0 24px 50px -26px rgba(0,0,0,.7)' }}>
          <img src={photo} alt="" className="w-full aspect-[3/4] object-cover" />
        </div>
        <div>
          <p
            className="flex items-center uppercase"
            style={{ color: 'rgba(255,255,255,.82)', gap: '.5rem', fontSize: '.82rem', fontWeight: 600, letterSpacing: '.18em', marginBottom: '.5rem' }}
          >
            <TriIcon color="#fff" />
            Por que escolher a gente
          </p>
          <h2 className="text-white uppercase" style={{ fontSize: 'clamp(2rem,4.4vw,3.4rem)', marginBottom: '2rem' }}>Diferenciais</h2>
          <div>
            {content.differentials.map((item, i) => (
              <div
                key={i}
                className="flex items-start"
                style={{ gap: '.6rem', padding: '1.3rem 0', borderTop: i > 0 ? '1px solid rgba(255,255,255,.24)' : undefined }}
              >
                <TriIcon color="#fff" className="mt-1.5" />
                <div>
                  <p className="text-white font-semibold" style={{ fontSize: '1.12rem' }}>{item.title}</p>
                  {item.description && (
                    <p className="mt-1 leading-relaxed" style={{ color: 'rgba(255,255,255,.85)', fontSize: '.99rem' }}>{item.description}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
