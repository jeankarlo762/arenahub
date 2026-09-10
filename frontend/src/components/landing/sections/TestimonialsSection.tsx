import { EyebrowLabel } from './EyebrowLabel'
import type { LandingSectionsContent } from './types'

export function TestimonialsSection({ content }: { content: LandingSectionsContent }) {
  if (content.testimonials.length === 0) return null
  const accent = content.themeColor || '#f97316'

  return (
    <section className="w-full" style={{ background: 'var(--lp-creme)' }}>
      <div className="mx-auto py-24" style={{ width: 'min(1180px, 90vw)' }}>
        <EyebrowLabel color={accent}>Quem joga, aprova</EyebrowLabel>
        <h2 className="uppercase" style={{ color: 'var(--lp-tinta)', fontSize: 'clamp(2rem,4.4vw,3.4rem)' }}>O que dizem sobre nós</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" style={{ gap: '1.6rem', marginTop: '3rem' }}>
          {content.testimonials.map((item, i) => (
            <figure
              key={i}
              className="relative"
              style={{ background: 'var(--lp-card)', borderRadius: '18px', padding: '2.2rem 1.7rem 1.7rem', boxShadow: 'var(--lp-sombra)', margin: 0 }}
            >
              <span
                className="absolute leading-none select-none"
                style={{ top: '-.7rem', left: '1.2rem', fontSize: '5rem', color: accent, fontFamily: 'Georgia, serif' }}
              >
                &ldquo;
              </span>
              <blockquote style={{ color: 'var(--lp-tinta)', margin: 0 }}>{item.text}</blockquote>
              <figcaption style={{ marginTop: '1.1rem', color: accent, fontWeight: 600, fontSize: '.95rem' }}>— {item.author}</figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  )
}
