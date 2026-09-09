import type { LandingSectionsContent } from './types'

export function AboutSection({ content }: { content: LandingSectionsContent }) {
  if (!content.aboutText) return null
  return (
    <section className="max-w-2xl mx-auto py-10 px-4">
      <h2 className="text-xl font-bold text-gray-900 dark:text-gray-50 mb-3">Sobre</h2>
      <p className="text-sm text-gray-600 dark:text-gray-300 whitespace-pre-line leading-relaxed">{content.aboutText}</p>
    </section>
  )
}
