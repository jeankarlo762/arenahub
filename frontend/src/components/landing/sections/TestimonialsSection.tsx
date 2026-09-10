import { EyebrowLabel } from './EyebrowLabel'
import type { LandingSectionsContent } from './types'

export function TestimonialsSection({ content }: { content: LandingSectionsContent }) {
  if (content.testimonials.length === 0) return null
  const accent = content.themeColor || '#f97316'

  return (
    <section className="w-full" style={{ background: 'var(--lp-creme)' }}>
      <div className="max-w-5xl mx-auto py-24 px-4">
        <EyebrowLabel color={accent}>Quem joga, aprova</EyebrowLabel>
        <h2 className="text-3xl sm:text-4xl mb-10 uppercase" style={{ color: 'var(--lp-tinta)' }}>O que dizem sobre nós</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {content.testimonials.map((item, i) => (
            <figure
              key={i}
              className="relative rounded-[18px] p-7 pt-9"
              style={{ background: 'var(--lp-card)', boxShadow: 'var(--lp-sombra)', margin: 0 }}
            >
              <span
                className="absolute -top-3 left-5 text-7xl leading-none select-none"
                style={{ color: accent, fontFamily: 'Georgia, serif' }}
              >
                &ldquo;
              </span>
              <blockquote className="text-sm leading-relaxed" style={{ color: 'var(--lp-tinta)', margin: 0 }}>{item.text}</blockquote>
              <figcaption className="text-sm font-semibold mt-4" style={{ color: accent }}>— {item.author}</figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  )
}
