import { ArrowDown } from 'lucide-react';
import AnimatedSection from '../AnimatedSection';
import Wordmark from '../Wordmark';
import { BRANDS, accentText } from '../../content';
import { useRouter } from '../../router';
import { useTheme } from '../../theme';
import { DISPLAY, MONO } from './shared';

const INTRO: Record<string, { subtitle: string; id: string }> = {
  arenahub: { subtitle: 'Software para arenas', id: 'mk-arena' },
  'mk-core': { subtitle: 'Tecnologia & IA', id: 'mk-core' },
  'mk-scale': { subtitle: 'Marketing & Growth', id: 'mk-growth' },
  'mk-sport-store': { subtitle: 'Sports Commerce', id: 'mk-sport-store' },
};

export default function EcosystemIntro() {
  const { goToSection } = useRouter();
  const { theme } = useTheme();
  return (
    <section id="ecossistema" className="gm-themed py-20 md:py-28 border-t gm-border" style={{ background: 'var(--gm-bg)' }}>
      <div className="max-w-6xl mx-auto px-4 md:px-6">
        <AnimatedSection className="text-center max-w-3xl mx-auto">
          <span className="text-xs text-brand-red uppercase tracking-widest" style={MONO}>
            // ECOSSISTEMA MK
          </span>
          <h2 className="text-[1.75rem] min-[380px]:text-3xl md:text-5xl font-black italic uppercase gm-text mt-4 leading-[1.08]" style={DISPLAY}>
            Quatro operações. Um único objetivo: <span className="text-brand-red">construir negócios melhores.</span>
          </h2>
          <p className="gm-text-70 text-base md:text-lg mt-5 leading-relaxed">
            Cada operação do Grupo MK foi desenvolvida para atuar em uma parte específica da tecnologia, operação e crescimento de empresas.
          </p>
        </AnimatedSection>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mt-12">
          {BRANDS.map((b, i) => {
            const info = INTRO[b.slug];
            return (
              <AnimatedSection key={b.slug} delay={0.07 * i}>
                <button
                  type="button"
                  onClick={() => goToSection(info.id)}
                  className="group w-full h-full text-left rounded-2xl border gm-border gm-surface p-5 md:p-6 flex flex-col gap-3 transition-transform hover:-translate-y-1"
                  style={{ borderTop: `2px solid ${b.accent}` }}
                >
                  <Wordmark brand={b} size="sm" />
                  <span className="gm-text-70 text-sm" style={{ color: accentText(b, theme) }}>
                    {info.subtitle}
                  </span>
                  <ArrowDown size={16} className="gm-text mt-auto opacity-60 group-hover:translate-y-1 transition-transform" />
                </button>
              </AnimatedSection>
            );
          })}
        </div>
      </div>
    </section>
  );
}
