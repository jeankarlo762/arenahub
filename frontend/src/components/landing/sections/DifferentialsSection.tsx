import type { LandingSectionsContent } from './types'

// Bloco sólido na cor da arena (não é mais um tom claro de fundo) — quebra o
// creme repetido das outras seções e dá o contraste forte que faltava. Lista
// editorial em vez de cards numerados 01-06: os itens não têm ordem real,
// então numerar era só decoração — aqui é um marcador triangular (mesma
// forma do EyebrowLabel) + divisória fina, sem fingir sequência.
export function DifferentialsSection({ content }: { content: LandingSectionsContent }) {
  if (content.differentials.length === 0) return null
  const accent = content.themeColor || '#f97316'

  return (
    <section className="w-full" style={{ background: accent }}>
      <div className="max-w-4xl mx-auto py-20 px-4 grid md:grid-cols-[1fr_1.6fr] gap-10 md:gap-14">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest mb-2 text-white/80">
            <svg width="8" height="8" viewBox="0 0 10 10" fill="none" aria-hidden="true">
              <path d="M5 0L10 10H0L5 0Z" fill="white" fillOpacity="0.8" />
            </svg>
            Por que escolher a gente
          </p>
          <h2 className="text-3xl font-extrabold text-white uppercase">Diferenciais</h2>
        </div>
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
    </section>
  )
}
