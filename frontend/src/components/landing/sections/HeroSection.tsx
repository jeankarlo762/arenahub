import type { LandingSectionsContent } from './types'

// Fileira de triângulos (ecoa a "tenda"/montanha da logo — mesmo vocabulário
// geométrico da marca, sem apelar pra imagética indígena literal/genérica).
const triangleRowSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="44" height="26"><path d="M0 26 L22 2 L44 26 Z" fill="white" fill-opacity="0.5"/></svg>`
const triangleRowBg = `url("data:image/svg+xml,${encodeURIComponent(triangleRowSvg)}")`

export function HeroSection({ content }: { content: LandingSectionsContent }) {
  const accent = content.themeColor || '#f97316'
  const title = content.heroTitle || content.tenantName

  return (
    <header
      className="relative w-full min-h-[80vh] flex items-center justify-center overflow-hidden"
      style={!content.heroPhotoUrl ? { background: `linear-gradient(160deg, ${accent}, #0f2c2e)` } : undefined}
    >
      {content.heroPhotoUrl && (
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${content.heroPhotoUrl})` }}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-[#0f2c2e]/85 via-[#0f2c2e]/40 to-black/15" />

      {/* Anéis decorativos + fileira de triângulos no rodapé (ecoa a
          tenda/montanha da logo — mesmo vocabulário geométrico da marca).
          Nenhum dos dois depende de dado da arena, funciona com qualquer cor. */}
      <div
        className="absolute -left-32 -bottom-32 w-96 h-96 rounded-full border-2 pointer-events-none opacity-20"
        style={{ borderColor: accent }}
      />
      <div
        className="absolute -right-20 top-10 w-64 h-64 rounded-full border pointer-events-none opacity-10"
        style={{ borderColor: '#fff' }}
      />
      <div
        className="absolute bottom-0 left-0 right-0 h-6 opacity-[0.18] pointer-events-none"
        style={{ backgroundImage: triangleRowBg, backgroundRepeat: 'repeat-x', backgroundSize: '44px 26px' }}
      />

      <div className="relative px-6 py-20 text-center max-w-2xl mx-auto flex flex-col items-center gap-5">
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
