import { useEffect, useState, type ReactNode } from 'react';
import { ArrowRight, MessageCircle } from 'lucide-react';
import AnimatedSection from '../AnimatedSection';
import { accentText, type Brand } from '../../content';
import { useRouter } from '../../router';
import { useTheme } from '../../theme';

export const MONO = { fontFamily: '"JetBrains Mono", monospace' } as const;
export const DISPLAY = { fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em' } as const;

export function waLink(text: string): string {
  return `https://wa.me/5548991221256?text=${encodeURIComponent(text)}`;
}

/** Cabeçalho padrão de cada operação: eyebrow numerado, categoria, headline e descrição. */
export function OperationHead({
  brand,
  index,
  headline,
  description,
  align = 'left',
}: {
  brand: Brand;
  index: string;
  headline: ReactNode;
  description: string;
  align?: 'left' | 'center';
}) {
  const { theme } = useTheme();
  const color = accentText(brand, theme);
  const center = align === 'center';
  return (
    <div className={center ? 'text-center max-w-3xl mx-auto' : ''}>
      <AnimatedSection>
        <div className={`flex items-center gap-3 flex-wrap ${center ? 'justify-center' : ''}`}>
          <span className="text-xs uppercase tracking-widest" style={{ ...MONO, color }}>
            // {index} · {brand.name}
          </span>
          <span
            className="text-[10px] uppercase tracking-widest px-2.5 py-1 rounded-full gm-text"
            style={{ ...MONO, background: `${brand.accent}22`, border: `1px solid ${brand.accent}55` }}
          >
            {brand.category}
          </span>
        </div>
      </AnimatedSection>
      <AnimatedSection delay={0.08}>
        <h2 className="text-[2rem] min-[380px]:text-4xl md:text-5xl font-black italic uppercase gm-text mt-5 leading-[1.05]" style={DISPLAY}>
          {headline}
        </h2>
      </AnimatedSection>
      <AnimatedSection delay={0.16}>
        <p className={`gm-text-70 text-base md:text-lg mt-5 leading-relaxed ${center ? '' : 'max-w-xl'}`}>{description}</p>
      </AnimatedSection>
    </div>
  );
}

/** CTA principal (leva à página da operação) + CTA secundário (WhatsApp com mensagem da operação). */
export function OperationCtas({
  brand,
  primaryLabel,
  path,
  secondaryLabel,
  waText,
  center = false,
}: {
  brand: Brand;
  primaryLabel: string;
  path: string;
  secondaryLabel: string;
  waText: string;
  center?: boolean;
}) {
  const { navigate } = useRouter();
  const { theme } = useTheme();
  // No tema claro, marcas com accent claro (prata, ciano) usam a variante escura pro botão manter contraste.
  const light = theme === 'light' && !!brand.accentTextLight;
  return (
    <AnimatedSection delay={0.24}>
      <div className={`flex flex-wrap gap-3 mt-8 ${center ? 'justify-center' : ''}`}>
        <button
          type="button"
          onClick={() => navigate(path)}
          className="inline-flex items-center justify-center gap-2 max-[479px]:w-full font-semibold px-6 py-3 rounded text-sm md:text-base transition-transform hover:-translate-y-0.5"
          style={{ background: light ? accentText(brand, theme) : brand.accent, color: light ? '#F8F8F8' : brand.ctaText }}
        >
          {primaryLabel}
          <ArrowRight size={17} />
        </button>
        <a
          href={waLink(waText)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 max-[479px]:w-full font-semibold px-6 py-3 rounded text-sm md:text-base border gm-border-strong gm-text gm-btn-ghost"
        >
          <MessageCircle size={17} />
          {secondaryLabel}
        </a>
      </div>
    </AnimatedSection>
  );
}

/** Casca de uma seção de operação: mesmo grid/spacing, muda só o brilho de fundo (accent). */
export function OperationShell({
  id,
  brand,
  alt = false,
  glow = 'top-right',
  children,
}: {
  id: string;
  brand: Brand;
  alt?: boolean;
  glow?: 'top-right' | 'top-left';
  children: ReactNode;
}) {
  const at = glow === 'top-right' ? '85% 0%' : '15% 0%';
  return (
    <section
      id={id}
      className="gm-themed relative py-24 md:py-32 border-t gm-border overflow-hidden"
      style={{ background: alt ? 'var(--gm-bg-alt)' : 'var(--gm-bg)' }}
    >
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none"
        style={{ background: `radial-gradient(60% 45% at ${at}, ${brand.accent}1F, transparent 70%)` }}
      />
      <div
        aria-hidden
        className="absolute top-0 left-0 right-0 h-px"
        style={{ background: `linear-gradient(90deg, transparent, ${brand.accent}88, transparent)` }}
      />
      <div className="relative max-w-6xl mx-auto px-4 md:px-6">{children}</div>
    </section>
  );
}

/**
 * Moldura de produto. Se existir um screenshot REAL em /screens/<file>, mostra ele;
 * caso contrário mostra `fallback` (uma interface ilustrativa, sinalizada como tal).
 */
export function ProductShot({
  file,
  alt,
  title,
  fallback,
  accent,
}: {
  file: string;
  alt: string;
  title: string;
  fallback: ReactNode;
  accent: string;
}) {
  const [real, setReal] = useState(false);
  useEffect(() => {
    const img = new Image();
    img.onload = () => setReal(true);
    img.onerror = () => setReal(false);
    img.src = `/screens/${file}`;
  }, [file]);

  return (
    <div
      className="rounded-2xl border gm-border-strong overflow-hidden"
      style={{ background: 'var(--gm-bg)', boxShadow: `0 40px 80px -30px ${accent}55, 0 0 0 1px ${accent}22` }}
    >
      <div className="flex items-center gap-2 px-4 py-2.5 border-b gm-border gm-surface">
        <span className="w-2.5 h-2.5 rounded-full" style={{ background: '#FF5F57' }} />
        <span className="w-2.5 h-2.5 rounded-full" style={{ background: '#FEBC2E' }} />
        <span className="w-2.5 h-2.5 rounded-full" style={{ background: '#28C840' }} />
        <span className="ml-3 text-[11px] gm-text-60 truncate" style={MONO}>
          {title}
        </span>
      </div>
      {real ? <img src={`/screens/${file}`} alt={alt} className="block w-full h-auto" loading="lazy" /> : fallback}
    </div>
  );
}

export function IllustrativeTag({ children = 'Interface ilustrativa · dados demonstrativos' }: { children?: string }) {
  return (
    <span
      className="inline-block text-[10px] uppercase tracking-widest px-2 py-1 rounded gm-text-60 gm-surface-2"
      style={MONO}
    >
      {children}
    </span>
  );
}
