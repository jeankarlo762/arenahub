import { EyebrowLabel } from './EyebrowLabel'
import type { LandingSectionsContent } from './types'

export function AboutSection({ content }: { content: LandingSectionsContent }) {
  if (!content.aboutText) return null
  const accent = content.themeColor || '#f97316'
  return (
    <section className="w-full">
      <div className="max-w-2xl mx-auto py-16 px-4">
        <EyebrowLabel color={accent}>Conheça a arena</EyebrowLabel>
        <h2 className="text-3xl font-extrabold text-gray-900 dark:text-gray-50 mb-4 uppercase">Sobre</h2>
        <p className="text-base text-gray-600 dark:text-gray-300 whitespace-pre-line leading-relaxed">{content.aboutText}</p>
      </div>
    </section>
  )
}
