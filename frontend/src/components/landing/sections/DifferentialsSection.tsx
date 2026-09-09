import { EyebrowLabel } from './EyebrowLabel'
import type { LandingSectionsContent } from './types'

export function DifferentialsSection({ content }: { content: LandingSectionsContent }) {
  if (content.differentials.length === 0) return null
  const accent = content.themeColor || '#f97316'

  return (
    <section className="w-full" style={{ background: `${accent}0d` }}>
      <div className="max-w-4xl mx-auto py-16 px-4">
        <EyebrowLabel color={accent}>Por que escolher a gente</EyebrowLabel>
        <h2 className="text-3xl font-extrabold text-gray-900 dark:text-gray-50 mb-8 uppercase">Diferenciais</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-8">
          {content.differentials.map((item, i) => (
            <div key={i} className="relative pl-5 border-l-2" style={{ borderColor: `${accent}55` }}>
              <span
                className="absolute -left-[3px] top-0 w-1.5 h-8 rounded-full"
                style={{ background: accent }}
              />
              <p
                className="text-4xl font-extrabold leading-none mb-1 select-none"
                style={{ color: `${accent}33`, fontFamily: "'Big Shoulders Display', sans-serif" }}
              >
                {String(i + 1).padStart(2, '0')}
              </p>
              <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{item.title}</p>
              {item.description && (
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1.5 leading-relaxed">{item.description}</p>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
