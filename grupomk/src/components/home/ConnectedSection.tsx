import { ArrowDown, ArrowRight } from 'lucide-react';
import AnimatedSection from '../AnimatedSection';
import { BRANDS, accentText } from '../../content';
import { useRouter } from '../../router';
import { useTheme } from '../../theme';
import { DISPLAY, MONO } from './shared';

// Ordem do fluxo: aquisição → tecnologia → software especializado → ecossistema esportivo.
const FLOW = [
  { slug: 'mk-scale', id: 'mk-growth', text: 'Aquisição e crescimento' },
  { slug: 'mk-core', id: 'mk-core', text: 'Tecnologia, IA e automação' },
  { slug: 'arenahub', id: 'mk-arena', text: 'Software especializado' },
  { slug: 'mk-sport-store', id: 'mk-sport-store', text: 'Ecossistema esportivo' },
];

export default function ConnectedSection() {
  const { goToSection } = useRouter();
  const { theme } = useTheme();
  return (
    <section id="integracao" className="gm-themed py-24 md:py-32 border-t gm-border" style={{ background: 'var(--gm-bg-alt)' }}>
      <div className="max-w-6xl mx-auto px-4 md:px-6">
        <AnimatedSection className="text-center max-w-3xl mx-auto">
          <span className="text-xs text-brand-red uppercase tracking-widest" style={MONO}>
            // INTEGRAÇÃO
          </span>
          <h2 className="text-[1.75rem] min-[380px]:text-3xl md:text-5xl font-black italic uppercase gm-text mt-4 leading-[1.08]" style={DISPLAY}>
            Um ecossistema que <span className="text-brand-red">trabalha conectado.</span>
          </h2>
        </AnimatedSection>

        <div className="flex flex-col lg:flex-row items-stretch gap-3 lg:gap-2 mt-14">
          {FLOW.map((step, i) => {
            const b = BRANDS.find((x) => x.slug === step.slug)!;
            return (
              <div key={step.slug} className="flex flex-col lg:flex-row items-stretch lg:flex-1 gap-3 lg:gap-2">
                <AnimatedSection delay={0.1 * i} className="lg:flex-1">
                  <button
                    type="button"
                    onClick={() => goToSection(step.id)}
                    className="w-full h-full text-left rounded-2xl border gm-border gm-surface p-6 transition-transform hover:-translate-y-1"
                    style={{ borderTop: `2px solid ${b.accent}` }}
                  >
                    <span className="text-[10px] tracking-widest gm-text-60" style={MONO}>
                      0{i + 1}
                    </span>
                    <p
                      className="font-black italic uppercase text-xl mt-2"
                      style={{ ...DISPLAY, color: accentText(b, theme) }}
                    >
                      {b.name}
                    </p>
                    <p className="gm-text-70 text-sm mt-1.5">{step.text}</p>
                  </button>
                </AnimatedSection>
                {i < FLOW.length - 1 && (
                  <div className="flex items-center justify-center gm-text-60 lg:px-0.5" aria-hidden>
                    <ArrowDown size={20} className="lg:hidden" />
                    <ArrowRight size={20} className="hidden lg:block" />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <AnimatedSection delay={0.2} className="max-w-2xl mx-auto text-center mt-12">
          <p className="gm-text-70 text-sm md:text-base leading-relaxed">
            Isso não significa que uma empresa precise contratar todas as operações. O Grupo MK reúne competências diferentes que
            podem trabalhar de forma complementar — quando fizer sentido para o seu negócio.
          </p>
        </AnimatedSection>
      </div>
    </section>
  );
}
