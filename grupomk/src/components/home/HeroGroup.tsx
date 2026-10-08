import { ArrowDown, MessageCircle } from 'lucide-react';
import AnimatedSection from '../AnimatedSection';
import { BRANDS, LINKS, accentText } from '../../content';
import { useRouter } from '../../router';
import { useTheme } from '../../theme';
import { DISPLAY, MONO } from './shared';

// Posição (em %) de cada operação na composição orbital + id da seção de destino.
// As pílulas da direita são ancoradas por `right` para nunca ultrapassarem a borda em telas estreitas.
const ORBIT: Record<string, { top: string; left?: string; right?: string; id: string; delay: string }> = {
  arenahub: { top: '10%', left: '2%', id: 'mk-arena', delay: '0s' },
  'mk-core': { top: '4%', right: '0%', id: 'mk-core', delay: '0.8s' },
  'mk-scale': { top: '74%', left: '0%', id: 'mk-growth', delay: '1.6s' },
  'mk-sport-store': { top: '82%', right: '0%', id: 'mk-sport-store', delay: '2.4s' },
};

function OrbitComposition() {
  const { goToSection } = useRouter();
  const { theme } = useTheme();
  return (
    <div className="relative w-full max-w-[440px] aspect-square mx-auto" aria-label="Operações do Grupo MK">
      <svg viewBox="0 0 440 440" className="absolute inset-0 w-full h-full" aria-hidden>
        <circle cx="220" cy="220" r="86" fill="none" stroke="var(--gm-border-strong)" />
        <g className="gm-orbit">
          <circle cx="220" cy="220" r="140" fill="none" stroke="var(--gm-border-strong)" strokeDasharray="3 7" />
          <circle cx="220" cy="80" r="4" fill="#B80000" />
          <circle cx="360" cy="220" r="3" fill="var(--gm-text)" fillOpacity="0.5" />
        </g>
        <g className="gm-orbit-rev">
          <circle cx="220" cy="220" r="200" fill="none" stroke="var(--gm-border)" strokeDasharray="2 9" />
          <circle cx="80" cy="360" r="3" fill="#B80000" />
        </g>
        <circle cx="220" cy="220" r="56" fill="#0A0A0A" stroke="#B80000" strokeWidth="1.5" />
        <text
          x="220"
          y="238"
          textAnchor="middle"
          fontSize="46"
          fontWeight="900"
          fontStyle="italic"
          fontFamily='"Archivo", sans-serif'
          fill="#B80000"
          letterSpacing="-3"
        >
          MK
        </text>
      </svg>

      {BRANDS.map((b) => {
        const pos = ORBIT[b.slug];
        return (
          <button
            key={b.slug}
            type="button"
            onClick={() => goToSection(pos.id)}
            className="gm-float absolute inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-full border gm-border-strong px-3 sm:px-3.5 py-2 text-[10px] sm:text-[11px] md:text-xs font-bold uppercase tracking-wider gm-text"
            style={{
              top: pos.top,
              left: pos.left,
              right: pos.right,
              animationDelay: pos.delay,
              background: 'var(--gm-navbar-bg)',
              backdropFilter: 'blur(8px)',
              fontFamily: '"Archivo", sans-serif',
            }}
          >
            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: accentText(b, theme) }} />
            {b.name}
          </button>
        );
      })}
    </div>
  );
}

export default function HeroGroup() {
  const { goToSection } = useRouter();
  return (
    <section className="gm-themed relative pt-28 pb-20 md:pt-40 md:pb-28 overflow-hidden" style={{ background: 'var(--gm-bg)' }}>
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none"
        style={{ background: 'radial-gradient(55% 55% at 78% 30%, rgba(184,0,0,0.16), transparent 70%)' }}
      />
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none gm-grid-bg"
      />

      <div className="relative max-w-6xl mx-auto px-4 md:px-6 grid lg:grid-cols-2 gap-12 lg:gap-14 items-center">
        <div>
          <AnimatedSection>
            <span className="text-xs text-brand-red uppercase tracking-widest" style={MONO}>
              // GRUPO MK
            </span>
          </AnimatedSection>
          <AnimatedSection delay={0.08}>
            <h1 className="text-[2rem] min-[380px]:text-4xl sm:text-5xl font-black italic uppercase gm-text mt-5 leading-[1.05]" style={DISPLAY}>
              Construímos tecnologia para <span className="text-brand-red">arenas.</span>
            </h1>
          </AnimatedSection>
          <AnimatedSection delay={0.16}>
            <p className="gm-text-70 text-base md:text-lg max-w-xl mt-6 leading-relaxed">
              Software, inteligência artificial, crescimento e soluções especializadas conectadas em um único ecossistema.
            </p>
          </AnimatedSection>
          <AnimatedSection delay={0.24}>
            <div className="flex flex-col min-[480px]:flex-row min-[480px]:flex-wrap gap-3 mt-9">
              <button
                type="button"
                onClick={() => goToSection('ecossistema')}
                className="inline-flex items-center justify-center gap-2 bg-brand-red text-white font-semibold px-7 py-3.5 rounded hover:bg-[#8F0000] transition-colors text-base"
              >
                Conheça nossas soluções
                <ArrowDown size={17} />
              </button>
              <a
                href={LINKS.whatsappReuniao}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 font-semibold px-7 py-3.5 rounded border gm-border-strong gm-text gm-btn-ghost text-base"
              >
                <MessageCircle size={18} />
                Agendar reunião
              </a>
            </div>
          </AnimatedSection>
        </div>

        <AnimatedSection delay={0.2}>
          <OrbitComposition />
        </AnimatedSection>
      </div>
    </section>
  );
}
