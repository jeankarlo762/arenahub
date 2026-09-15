import AnimatedSection from '../AnimatedSection';
import { ABOUT, BRANDS } from '../../content';

export default function About() {
  return (
    <>
      <section className="relative pt-32 pb-16 md:pt-44 md:pb-20" style={{ background: '#0A0A0A' }}>
        <div className="max-w-4xl mx-auto px-4 md:px-6 text-center">
          <AnimatedSection>
            <span
              className="text-xs text-brand-red uppercase tracking-widest"
              style={{ fontFamily: '"JetBrains Mono", monospace' }}
            >
              // SOBRE NÓS
            </span>
            <h1
              className="text-4xl md:text-6xl font-black italic uppercase text-white mt-4 leading-[1.05]"
              style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em' }}
            >
              Um grupo, <span className="text-brand-red">quatro frentes.</span>
            </h1>
            <p className="text-white/70 text-base md:text-lg max-w-2xl mx-auto mt-6 leading-relaxed">
              {ABOUT.mission}
            </p>
          </AnimatedSection>
        </div>
      </section>

      <section className="py-16 border-t border-white/8" style={{ background: '#0A0A0A' }}>
        <div className="max-w-5xl mx-auto px-4 md:px-6">
          <AnimatedSection className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {ABOUT.pillars.map((p) => (
              <div key={p.title} className="p-6 rounded-2xl border border-white/8 bg-white/[0.02]">
                <h3
                  className="text-lg font-black italic uppercase text-brand-red mb-2"
                  style={{ fontFamily: '"Archivo", sans-serif' }}
                >
                  {p.title}
                </h3>
                <p className="text-white/60 text-sm leading-relaxed">{p.description}</p>
              </div>
            ))}
          </AnimatedSection>
        </div>
      </section>

      <section className="py-20 border-t border-white/8" style={{ background: '#0A0A0A' }}>
        <div className="max-w-5xl mx-auto px-4 md:px-6">
          <AnimatedSection className="text-center mb-14">
            <h2
              className="text-3xl md:text-4xl font-black italic uppercase text-white leading-tight"
              style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em' }}
            >
              As quatro operações
            </h2>
          </AnimatedSection>

          <div className="flex flex-col gap-4">
            {BRANDS.map((brand, i) => (
              <AnimatedSection key={brand.slug} delay={i * 0.06}>
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6 p-6 rounded-2xl border border-white/8 bg-white/[0.02]">
                  <span
                    className="text-xl font-black italic uppercase w-40 shrink-0"
                    style={{ fontFamily: '"Archivo", sans-serif', color: brand.accent, letterSpacing: '-0.02em' }}
                  >
                    {brand.name}
                  </span>
                  <p className="text-white/60 text-sm leading-relaxed flex-1">{brand.description}</p>
                </div>
              </AnimatedSection>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
