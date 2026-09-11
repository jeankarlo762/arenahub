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
    <header className="relative w-full min-h-[92vh] flex items-center justify-center overflow-hidden [clip-path:polygon(0_0,100%_0,100%_92%,0_100%)]">
      <div
        className="absolute inset-0 bg-cover"
        style={{ backgroundImage: `url(${bgPhoto})`, backgroundPosition: 'center 62%' }}
      />
      <div
        className="absolute inset-0"
        style={{ background: `linear-gradient(168deg, ${darken(accent, 0.79)}e6 0%, #66542db8 42%, ${DEEP_SHADE}f7 100%)` }}
      />
      <div className="absolute inset-0 opacity-20 mix-blend-overlay pointer-events-none" style={{ backgroundImage: GRAO }} />

      {/* Anéis decorativos — ecoam a forma redonda do emblema da logo, não
          dependem de dado da arena, funcionam com qualquer cor de acento. */}
      <div className="absolute w-[820px] h-[820px] -top-[190px] -right-[260px] rounded-full border pointer-events-none" style={{ borderColor: 'rgba(253,248,238,.16)' }} />
      <div className="absolute w-[620px] h-[620px] -bottom-[160px] -left-[220px] rounded-full border pointer-events-none" style={{ borderColor: 'rgba(253,248,238,.16)' }} />

      <div className="relative pt-20 pb-36 text-center mx-auto flex flex-col items-center gap-5" style={{ width: 'min(1180px, 90vw)' }}>
        <div
          className="w-[114px] h-[114px] mb-2 rounded-[26px] flex items-center justify-center"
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
              className="w-[86px] h-[86px] object-contain"
            />
          ) : (
            <span className="text-2xl font-bold" style={{ color: accent, fontFamily: "'Anton', sans-serif" }}>
              {content.tenantName.charAt(0)}
            </span>
          )}
        </div>
        <h1
          className="uppercase text-white text-balance mx-auto"
          // line-height 1 (leading-none) cortava o acento de "experiência" no
          // "A" da linha de cima quando o título quebra em 3 linhas — 1.15 dá
          // respiro suficiente pro acento sem afastar demais as linhas.
          style={{ fontSize: 'clamp(2.6rem, 6.2vw, 5.2rem)', maxWidth: '16ch', lineHeight: 1.25 }}
        >
          {title}
        </h1>
        {content.heroSubtitle && (
          <p className="max-w-[52ch]" style={{ fontSize: '1.12rem', color: 'rgba(253,248,238,.86)' }}>{content.heroSubtitle}</p>
        )}
        {content.ctaUrl && (
          <a
            href={content.ctaUrl}
            target="_blank"
            rel="noreferrer"
            onClick={onCtaClick}
            className="inline-flex items-center gap-2 rounded-full text-white hover:opacity-90 hover:-translate-y-0.5 transition-all"
            style={{ background: accent, padding: '.95rem 2rem', fontWeight: 600, fontSize: '1.02rem', boxShadow: 'var(--lp-sombra)' }}
          >
            {content.ctaLabel || 'Reservar horário'}
          </a>
        )}
      </div>
    </header>
  )
}
