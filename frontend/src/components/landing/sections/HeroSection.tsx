import type { LandingSectionsContent } from './types'

// Verde-petróleo do fundo do Hero — a "sombra"/água por trás da cor da arena.
// Reaproveitado como segundo tom da paleta (ver DifferentialsSection e
// ContactSection) em vez de inventar uma cor nova sem relação com o resto.
export const DEEP_SHADE = '#0f2c2e'

export function HeroSection({ content }: { content: LandingSectionsContent }) {
  const accent = content.themeColor || '#f97316'
  const title = content.heroTitle || content.tenantName

  return (
    <header
      className="relative w-full min-h-[85vh] flex items-center justify-center overflow-hidden [clip-path:polygon(0_0,100%_0,100%_92%,0_100%)]"
      style={!content.heroPhotoUrl ? { background: `linear-gradient(160deg, ${accent}, ${DEEP_SHADE})` } : undefined}
    >
      {content.heroPhotoUrl && (
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${content.heroPhotoUrl})` }}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-[#0f2c2e]/85 via-[#0f2c2e]/40 to-black/15" />

      {/* Anéis decorativos — ecoam a forma redonda do emblema da logo, não
          dependem de dado da arena, funcionam com qualquer cor de acento. */}
      <div
        className="absolute -left-32 -bottom-32 w-96 h-96 rounded-full border-2 pointer-events-none opacity-20"
        style={{ borderColor: accent }}
      />
      <div
        className="absolute -right-20 top-10 w-64 h-64 rounded-full border pointer-events-none opacity-10"
        style={{ borderColor: '#fff' }}
      />

      <div className="relative px-6 py-20 pb-28 text-center max-w-2xl mx-auto flex flex-col items-center gap-5">
        {content.logoPhotoUrl && (
          <img
            src={content.logoPhotoUrl}
            alt={content.tenantName}
            className="h-20 sm:h-24 w-auto max-w-[80%] rounded-2xl shadow-xl"
          />
        )}
        <h1 className="text-4xl sm:text-6xl font-bold text-white leading-tight text-balance">{title}</h1>
        {content.heroSubtitle && (
          <p className="text-base sm:text-xl text-gray-100/90">{content.heroSubtitle}</p>
        )}
        {content.ctaUrl && (
          <a
            href={content.ctaUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 px-8 py-4 rounded-full text-white font-semibold text-base shadow-lg hover:opacity-90 hover:-translate-y-0.5 transition-all"
            style={{ background: accent }}
          >
            {content.ctaLabel || 'Reservar horário'}
          </a>
        )}
      </div>
    </header>
  )
}
