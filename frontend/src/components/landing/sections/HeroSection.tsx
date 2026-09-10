import type { LandingSectionsContent } from './types'

// Verde-petróleo do fundo do Hero — a "sombra"/água por trás da cor da arena.
// Reaproveitado como segundo tom da paleta (ver DifferentialsSection e
// ContactSection) em vez de inventar uma cor nova sem relação com o resto.
export const DEEP_SHADE = '#172b2e'

// Textura de grão sutil sobre o gradiente do Hero — puramente decorativa
// (ruído SVG em data-uri), não depende de nenhum dado da arena.
const GRAO = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)' opacity='.5'/%3E%3C/svg%3E\")"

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
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(168deg, ${accent}e6 0%, #66542db8 42%, ${DEEP_SHADE}f7 100%)` }}
      />
      <div className="absolute inset-0 opacity-20 mix-blend-overlay pointer-events-none" style={{ backgroundImage: GRAO }} />

      {/* Anéis decorativos — ecoam a forma redonda do emblema da logo, não
          dependem de dado da arena, funcionam com qualquer cor de acento. */}
      <div className="absolute w-[820px] h-[820px] -top-48 -right-64 rounded-full border pointer-events-none" style={{ borderColor: 'rgba(253,248,238,.16)' }} />
      <div className="absolute w-[620px] h-[620px] -bottom-40 -left-56 rounded-full border pointer-events-none" style={{ borderColor: 'rgba(253,248,238,.16)' }} />

      <div className="relative px-6 py-20 pb-28 text-center max-w-2xl mx-auto flex flex-col items-center gap-5">
        <div className="w-[114px] h-[114px] mb-2 rounded-[26px] flex items-center justify-center shadow-xl" style={{ background: 'var(--lp-creme-2)' }}>
          {content.logoPhotoUrl ? (
            <img
              src={content.logoPhotoUrl}
              alt={content.tenantName}
              className="w-[88px] h-[88px] rounded-full object-cover"
            />
          ) : (
            <span className="text-2xl font-bold" style={{ color: accent, fontFamily: "'Anton', sans-serif" }}>
              {content.tenantName.charAt(0)}
            </span>
          )}
        </div>
        <h1
          className="uppercase text-white leading-none text-balance mx-auto"
          style={{ fontSize: 'clamp(2.6rem, 6.2vw, 5.2rem)', maxWidth: '16ch' }}
        >
          {title}
        </h1>
        {content.heroSubtitle && (
          <p className="text-base sm:text-xl text-[#fdf8ee]/90 max-w-[52ch]">{content.heroSubtitle}</p>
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
