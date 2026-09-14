import type { LandingSectionsContent } from './types'
import { TriIcon } from './TriIcon'

// Faixa verde inclinada com marquee — elemento puramente decorativo entre
// Sobre e Diferenciais (referência visual Arena Tribo). O texto usa dados
// reais (tipos de quadra cadastrados), não uma lista fixa de esportes, para
// funcionar com qualquer tenant. Some se não houver quadra cadastrada.
export function MarqueeStripSection({ content }: { content: LandingSectionsContent }) {
  const labels = Array.from(new Set(content.courts.map((c) => c.type).filter(Boolean)))
  if (labels.length === 0) return null

  const track = (key: string) => (
    <div key={key} className="flex" style={{ gap: '1.9rem', paddingRight: '1.9rem' }}>
      {labels.map((label, i) => (
        <span
          key={i}
          className="flex items-center uppercase whitespace-nowrap"
          style={{ gap: '1.9rem', fontFamily: "'Anton', sans-serif", fontSize: '1.1rem', letterSpacing: '.04em', color: '#e0a04a' }}
        >
          {label}
          <TriIcon color="#e0a04a" />
        </span>
      ))}
    </div>
  )

  return (
    <div className="w-full relative z-10" style={{ margin: '5rem 0 -1rem', overflowX: 'hidden', overflowY: 'visible' }} aria-hidden="true">
      <div
        className="overflow-hidden"
        style={{ background: 'var(--lp-verde)', transform: 'rotate(-1.6deg) scale(1.06)', padding: '.85rem 0' }}
      >
        <div className="flex w-max motion-safe:animate-[lp-marquee_32s_linear_infinite]">
          {track('a')}
          {track('b')}
        </div>
      </div>
      <style>{`@keyframes lp-marquee{to{transform:translateX(-50%)}}`}</style>
    </div>
  )
}
