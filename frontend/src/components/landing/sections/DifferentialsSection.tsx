import type { LandingSectionsContent } from './types'
import differentialsFallback from '../../../assets/landing/differentials-fallback.jpg'

// Bloco sólido na cor da arena (não é mais um tom claro de fundo) — quebra o
// creme repetido das outras seções e dá o contraste forte que faltava. Lista
// editorial em vez de cards numerados 01-06: os itens não têm ordem real,
// então numerar era só decoração — aqui é um marcador triangular (mesma
// forma do EyebrowLabel) + divisória fina, sem fingir sequência. A foto
// vertical não tem campo próprio no admin, reaproveita galeria/Hero antes de
// cair no fallback ilustrativo (mesma regra da AboutSection).
export function DifferentialsSection({ content }: { content: LandingSectionsContent }) {
  if (content.differentials.length === 0) return null
  const accent = content.themeColor || '#f97316'
  const photo = content.galleryPhotoUrls[1] || content.galleryPhotoUrls[0] || content.heroPhotoUrl || differentialsFallback

  return (
    <section className="w-full" style={{ background: accent }}>
      <div className="max-w-5xl mx-auto py-24 px-4 grid md:grid-cols-[.85fr_1.15fr] gap-14 md:gap-16">
        <div className="rounded-[18px] overflow-hidden hidden md:block" style={{ boxShadow: '0 24px 50px -26px rgba(0,0,0,.7)' }}>
          <img src={photo} alt="" className="w-full aspect-[3/4] object-cover" />
        </div>
        <div>
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest mb-2 text-white/80">
            <svg width="8" height="8" viewBox="0 0 10 10" fill="none" aria-hidden="true">
              <path d="M5 0L10 10H0L5 0Z" fill="white" fillOpacity="0.8" />
            </svg>
            Por que escolher a gente
          </p>
          <h2 className="text-3xl sm:text-4xl text-white uppercase mb-8">Diferenciais</h2>
          <div>
            {content.differentials.map((item, i) => (
              <div key={i} className={`flex items-start gap-3 py-4 ${i > 0 ? 'border-t border-white/20' : ''}`}>
                <svg width="9" height="9" viewBox="0 0 10 10" fill="none" aria-hidden="true" className="shrink-0 mt-1.5">
                  <path d="M5 0L10 10H0L5 0Z" fill="white" />
                </svg>
                <div>
                  <p className="text-base font-semibold text-white">{item.title}</p>
                  {item.description && (
                    <p className="text-sm text-white/75 mt-1 leading-relaxed">{item.description}</p>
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
