import type { ReactNode } from 'react';
import AnimatedSection from './AnimatedSection';

/** Logo do Grupo MK: "MK" vermelho inclinado sobre quadrado branco (regra da marca em fundo escuro). */
export function GrupoMkLogo({ size = 36, withName = true }: { size?: number; withName?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 leading-none" role="img" aria-label="Grupo MK">
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="shrink-0">
        <rect x="0.5" y="0.5" width="63" height="63" rx="14" fill="#FFFFFF" stroke="rgb(var(--c-border))" />
        <g fill="#B80000" transform="translate(5.6 0) skewX(-10)">
          <polygon points="8,46 8,18 14.5,18 21,30 27.5,18 34,18 34,46 28,46 28,28 22.5,38 19.5,38 14,28 14,46" />
          <polygon points="38,18 44,18 44,28 51,18 58,18 49,31 58,46 51,46 44,34 44,46 38,46" />
        </g>
      </svg>
      {withName && (
        <span className="mk-display text-fg whitespace-nowrap" style={{ fontSize: Math.round(size * 0.5) }}>
          Grupo <span className="text-mk-500">MK</span>
        </span>
      )}
    </span>
  );
}

/** Símbolo do Arena Hub (mesmo do sistema, visual Pulso): "A" em chevron com a bola. */
export function ArenaHubMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden className="shrink-0">
      <rect width="48" height="48" rx="14" fill="#B80000" />
      <path d="M13.5 33.5 24 14l10.5 19.5" fill="none" stroke="#fff" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24" cy="33" r="3.3" fill="#fff" />
    </svg>
  );
}

export function ArenaHubLogo({ size = 32 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2 leading-none text-fg" role="img" aria-label="Arena Hub">
      <ArenaHubMark size={size} />
      <span className="font-bold tracking-tight" style={{ fontSize: Math.round(size * 0.62) }}>
        Arena<span className="font-light">Hub</span>
      </span>
    </span>
  );
}

type Variant = 'primary' | 'secondary' | 'ghost';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-mk-500 text-white hover:bg-mk-600 active:bg-mk-700 shadow-[0_8px_24px_-8px_rgba(184,0,0,0.6)]',
  secondary: 'bg-surface text-fg border border-line hover:bg-surface-hover',
  ghost: 'text-fg hover:bg-surface-hover',
};

export function ButtonLink({
  href,
  children,
  variant = 'primary',
  size = 'md',
  external = true,
  className = '',
}: {
  href: string;
  children: ReactNode;
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg';
  external?: boolean;
  className?: string;
}) {
  const sizes = { sm: 'text-sm px-4 py-2', md: 'text-sm px-5 py-3', lg: 'text-base px-7 py-3.5' };
  return (
    <a
      href={href}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      className={`inline-flex items-center justify-center gap-2 rounded-lg italic font-semibold whitespace-nowrap transition-colors ${sizes[size]} ${VARIANTS[variant]} ${className}`}
    >
      {children}
    </a>
  );
}

export function Eyebrow({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span className={`mk-eyebrow inline-flex items-center gap-2 text-xs text-mk-500 ${className}`}>
      <span className="h-px w-6 bg-mk-500" aria-hidden />
      {children}
    </span>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  text,
  center = false,
}: {
  eyebrow: string;
  title: ReactNode;
  text?: string;
  center?: boolean;
}) {
  return (
    <AnimatedSection className={center ? 'text-center max-w-3xl mx-auto' : 'max-w-2xl'}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="mk-display text-3xl md:text-5xl leading-[1.08] mt-4 text-fg">{title}</h2>
      {text && <p className="text-fg-2 text-base md:text-lg leading-relaxed mt-5">{text}</p>}
    </AnimatedSection>
  );
}

export function Container({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`w-full max-w-6xl mx-auto px-5 md:px-6 ${className}`}>{children}</div>;
}
