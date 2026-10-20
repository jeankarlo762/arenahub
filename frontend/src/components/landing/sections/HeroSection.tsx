import type { LandingSectionsContent } from './types'
import heroFallback from '../../../assets/landing/hero-fallback.jpg'

// Verde-petróleo do fundo do Hero — a "sombra"/água por trás da cor da arena.
// Reaproveitado como segundo tom da paleta (ver DifferentialsSection e
// ContactSection) em vez de inventar uma cor nova sem relação com o resto.
export const DEEP_SHADE = '#172b2e'

// Textura de grão sutil sobre o gradiente do Hero — puramente decorativa
// (ruído SVG em data-uri), não depende de nenhum dado da arena.
const GRAO = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)' opacity='.5'/%3E%3C/svg%3E\")"

// A referência não usa a cor de acento crua no degradê do Hero, usa uma
// versão ~20% mais escura dela (photo por baixo já é clara/vívida, acento
// puro em cima "estoura"). Escurece proporcionalmente, mantendo dinâmico.
function darken(hex: string, factor: number): string {
  const m = hex.replace('#', '')
  const n = m.length === 3 ? m.split('').map((c) => c + c).join('') : m
  const toHex = (v: number) => Math.round(v).toString(16).padStart(2, '0')
  const r = parseInt(n.slice(0, 2), 16) * factor
  const g = parseInt(n.slice(2, 4), 16) * factor
  const b = parseInt(n.slice(4, 6), 16) * factor
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`
}

export function HeroSection({ content, onCtaClick }: { content: LandingSectionsContent; onCtaClick?: () => void }) {
  const accent = content.themeColor || '#f97316'
  const title = content.heroTitle || content.tenantName
  // Sem foto própria cadastrada, cai numa foto ilustrativa (mesma regra de
  // fallback de Sobre/Diferenciais) em vez de gradiente liso — a referência
  // sempre mostra uma foto por trás do degradê do Hero.
  const bgPhoto = content.heroPhotoUrl || heroFallback

  return (
    <header className="relative w-full min-h-[86vh] flex items-center justify-center overflow-hidden [clip-path:polygon(0_0,100%_0,100%_96%,0_100%)]">
      <div
        className="absolute inset-0 bg-cover"
        style={{ backgroundImage: `url(${bgPhoto})`, backgroundPosition: 'center 62%' }}
      />
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(168deg, ${darken(accent, 0.79)}e6 0%, #66542db8 42%, ${DEEP_SHADE}f7 100%)` }}
      />
      <div className="absolute inset-0 opacity-20 mix-blend-overlay pointer-events-none" style={{ backgroundImage: GRAO }} />

      <div className="relative pt-16 pb-24 text-center mx-auto flex flex-col items-center gap-4" style={{ width: 'min(1040px, 90vw)' }}>
        <div
          className="w-[96px] h-[96px] mb-1 rounded-[22px] flex items-center justify-center"
          // Fundo sempre claro nos dois temas (não segue --lp-creme-2 no
          // escuro) — logo cadastrada tem fundo próprio claro/opaco (nem toda
          // arena sobe arte transparente), então o quadrado escurecer sozinho
          // cria contraste feio ao redor da imagem. Pendência: revisitar
          // quando houver um jeito de tratar isso por logo (ex.: detectar
          // fundo transparente) em vez de fixar claro pra todo mundo.
          style={{ background: '#fff', boxShadow: '0 20px 45px -20px rgba(0,0,0,.7)' }}
        >
          {content.logoPhotoUrl ? (
            <img
              src={content.logoPhotoUrl}
              alt={content.tenantName}
              className="w-[74px] h-[74px] object-contain"
            />
          ) : (
            <span className="text-2xl font-bold" style={{ color: accent, fontFamily: "'Anton', sans-serif" }}>
              {content.tenantName.charAt(0)}
            </span>
          )}
        </div>
        <h1
          className="uppercase text-white text-balance mx-auto break-words max-w-full"
          style={{ fontSize: 'clamp(2.8rem, 5.1vw, 4.75rem)', maxWidth: '820px', lineHeight: 1.04 }}
        >
          {title}
        </h1>
        {content.heroSubtitle && (
          <p className="max-w-[48ch]" style={{ fontSize: '1rem', lineHeight: 1.65, color: 'rgba(253,248,238,.86)' }}>{content.heroSubtitle}</p>
        )}
        {content.ctaUrl && (
          <a
            href={content.ctaUrl}
            target="_blank"
            rel="noreferrer"
            onClick={onCtaClick}
            className="mt-1 inline-flex items-center gap-2 rounded-full text-white hover:opacity-90 hover:-translate-y-0.5 transition-all"
            style={{ background: accent, padding: '.95rem 2rem', fontWeight: 600, fontSize: '1.02rem', boxShadow: 'var(--lp-sombra)' }}
          >
            {content.ctaLabel || 'Reservar horário'}
          </a>
        )}
      </div>
    </header>
  )
}
