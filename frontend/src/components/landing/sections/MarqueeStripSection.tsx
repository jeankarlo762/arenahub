import type { LandingSectionsContent } from './types'

// Faixa verde inclinada com marquee — elemento puramente decorativo entre
// Sobre e Diferenciais (referência visual Arena Tribo). O texto usa dados
// reais (tipos de quadra cadastrados), não uma lista fixa de esportes, para
// funcionar com qualquer tenant. Some se não houver quadra cadastrada.
export function MarqueeStripSection({ content }: { content: LandingSectionsContent }) {
  const labels = Array.from(new Set(content.courts.map((c) => c.type).filter(Boolean)))
  if (labels.length === 0) return null
  const text = labels.join('   •   ')

  return (
    <div className="w-full overflow-hidden -my-2 sm:-my-3 relative z-10" aria-hidden="true">
      <div
        className="py-3 sm:py-3.5 overflow-hidden"
        style={{ background: 'var(--lp-verde)', transform: 'rotate(-1.6deg) scale(1.06)' }}
      >
        <div className="flex w-max motion-safe:animate-[lp-marquee_28s_linear_infinite]">
          {[0, 1].map((i) => (
            <span
              key={i}
              className="uppercase whitespace-nowrap text-lg sm:text-xl pr-8 tracking-wide"
              style={{ fontFamily: "'Anton', sans-serif", color: '#e0a04a' }}
            >
              {text}&nbsp;&nbsp;&nbsp;
            </span>
          ))}
        </div>
      </div>
      <style>{`@keyframes lp-marquee{to{transform:translateX(-50%)}}`}</style>
    </div>
  )
}
