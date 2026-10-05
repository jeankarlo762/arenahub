import AnimatedSection from '../AnimatedSection';
import { ABOUT } from '../../content';
import { DISPLAY, MONO } from './shared';

export default function AboutHome() {
  return (
    <section id="sobre" className="gm-themed py-24 md:py-28 border-t gm-border" style={{ background: 'var(--gm-bg)' }}>
      <div className="max-w-5xl mx-auto px-4 md:px-6">
        <AnimatedSection className="text-center max-w-3xl mx-auto">
          <span className="text-xs text-brand-red uppercase tracking-widest" style={MONO}>
            // SOBRE O GRUPO MK
          </span>
          <h2 className="text-3xl md:text-5xl font-black italic uppercase gm-text mt-4 leading-[1.08]" style={DISPLAY}>
            Um grupo, <span className="text-brand-red">quatro frentes.</span>
          </h2>
          <p className="gm-text-70 text-base md:text-lg mt-5 leading-relaxed">{ABOUT.mission}</p>
        </AnimatedSection>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-12">
          {ABOUT.pillars.map((p, i) => (
            <AnimatedSection key={p.title} delay={0.08 * i}>
              <div className="h-full p-6 rounded-2xl border gm-border gm-surface">
                <h3 className="text-lg font-black italic uppercase text-brand-red mb-2" style={{ fontFamily: '"Archivo", sans-serif' }}>
                  {p.title}
                </h3>
                <p className="gm-text-70 text-sm leading-relaxed">{p.description}</p>
              </div>
            </AnimatedSection>
          ))}
        </div>
      </div>
    </section>
  );
}
