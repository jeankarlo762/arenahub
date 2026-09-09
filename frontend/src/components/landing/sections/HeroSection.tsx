import type { LandingSectionsContent } from './types'

export function HeroSection({ content }: { content: LandingSectionsContent }) {
  const accent = content.themeColor || '#f97316'
  const title = content.heroTitle || content.tenantName

  return (
    <header className="relative overflow-hidden rounded-2xl bg-gray-100 dark:bg-gray-800">
      {content.heroPhotoUrl && (
        <img
          src={content.heroPhotoUrl}
          alt={title}
          className="absolute inset-0 w-full h-full object-cover opacity-40"
        />
      )}
      <div className="relative px-6 py-16 sm:py-24 text-center max-w-2xl mx-auto flex flex-col items-center gap-4">
        <h1 className="text-3xl sm:text-5xl font-bold text-gray-900 dark:text-gray-50">{title}</h1>
        {content.heroSubtitle && (
          <p className="text-base sm:text-lg text-gray-600 dark:text-gray-300">{content.heroSubtitle}</p>
        )}
        {content.ctaUrl && (
          <a
            href={content.ctaUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-white font-semibold shadow-sm hover:opacity-90 transition-opacity"
            style={{ background: accent }}
          >
            {content.ctaLabel || 'Reservar horário'}
          </a>
        )}
      </div>
    </header>
  )
}
