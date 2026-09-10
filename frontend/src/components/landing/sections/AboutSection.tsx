import { EyebrowLabel } from './EyebrowLabel'
import type { LandingSectionsContent } from './types'

// Layout assimétrico (texto + bloco de número grande) em vez de parágrafo
// centralizado — dá um ponto de apoio visual à seção mesmo sem foto, e o
// número é real (conta as modalidades cadastradas), não decoração solta.
export function AboutSection({ content }: { content: LandingSectionsContent }) {
  if (!content.aboutText) return null
  const accent = content.themeColor || '#f97316'
  const sportsCount = content.courts.length

  return (
    <section className="w-full">
      <div className="max-w-4xl mx-auto py-20 px-4 grid md:grid-cols-[1.3fr_1fr] gap-10 md:gap-14 items-center">
        <div>
          <EyebrowLabel color={accent}>Conheça a arena</EyebrowLabel>
          <h2 className="text-3xl font-extrabold text-gray-900 dark:text-gray-50 mb-4 uppercase">Sobre</h2>
          <p className="text-base text-gray-600 dark:text-gray-300 whitespace-pre-line leading-relaxed">{content.aboutText}</p>
        </div>
        {sportsCount > 0 && (
          <div
            className="rounded-2xl p-8 flex flex-col items-center justify-center text-center border"
            style={{ borderColor: `${accent}33`, background: `${accent}0d` }}
          >
            <p
              className="text-7xl font-extrabold leading-none"
              style={{ color: accent, fontFamily: "'Big Shoulders Display', sans-serif" }}
            >
              {sportsCount}
            </p>
            <p className="text-xs font-bold uppercase tracking-widest mt-2 text-gray-500 dark:text-gray-400">
              {sportsCount === 1 ? 'Modalidade' : 'Modalidades de areia'}
            </p>
          </div>
        )}
      </div>
    </section>
  )
}
