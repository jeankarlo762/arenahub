import { EyebrowLabel } from './EyebrowLabel'
import type { LandingSectionsContent } from './types'

export function TestimonialsSection({ content }: { content: LandingSectionsContent }) {
  if (content.testimonials.length === 0) return null
  const accent = content.themeColor || '#f97316'

  return (
    <section className="w-full" style={{ background: `${accent}0d` }}>
      <div className="max-w-4xl mx-auto py-16 px-4">
        <EyebrowLabel color={accent}>Quem joga, aprova</EyebrowLabel>
        <h2 className="text-3xl font-extrabold text-gray-900 dark:text-gray-50 mb-8 uppercase">O que dizem sobre nós</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {content.testimonials.map((item, i) => (
            <div key={i} className="relative bg-white dark:bg-gray-800 rounded-xl shadow-sm p-6 pt-8">
              <span
                className="absolute -top-3 left-5 text-6xl leading-none select-none"
                style={{ color: accent, fontFamily: "'Big Shoulders Display', sans-serif" }}
              >
                &ldquo;
              </span>
              <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed">{item.text}</p>
              <p className="text-xs font-semibold mt-3" style={{ color: accent }}>— {item.author}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
