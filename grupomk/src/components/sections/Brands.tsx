import { ArrowUpRight } from 'lucide-react';
import AnimatedSection from '../AnimatedSection';
import { BRANDS } from '../../content';

export default function Brands() {
  return (
    <section id="operacoes" className="py-24" style={{ background: '#0A0A0A' }}>
      <div className="max-w-6xl mx-auto px-4 md:px-6">
        <AnimatedSection className="text-center mb-16">
          <span
            className="text-xs text-brand-red uppercase tracking-widest"
            style={{ fontFamily: '"JetBrains Mono", monospace' }}
          >
            // NOSSAS OPERAÇÕES
          </span>
          <h2
            className="text-4xl md:text-5xl font-black italic uppercase text-white mt-4 leading-tight"
            style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em' }}
          >
            Cada operação resolve<br />
            <span className="text-brand-red">um problema diferente.</span>
          </h2>
        </AnimatedSection>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {BRANDS.map((brand, i) => (
            <AnimatedSection key={brand.slug} delay={i * 0.08}>
              <div className="group h-full p-7 rounded-2xl border border-white/8 bg-white/[0.02] hover:bg-white/[0.04] transition-all flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <span
                    className="text-2xl font-black italic uppercase"
                    style={{ fontFamily: '"Archivo", sans-serif', color: brand.accent, letterSpacing: '-0.02em' }}
                  >
                    {brand.name}
                  </span>
                  {brand.href && (
                    <a
                      href={brand.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-white/40 group-hover:text-white transition-colors"
                      aria-label={`Visitar ${brand.name}`}
                    >
                      <ArrowUpRight size={20} />
                    </a>
                  )}
                </div>
                <span
                  className="text-[10px] uppercase tracking-widest w-fit px-2 py-1 rounded-full"
                  style={{ fontFamily: '"JetBrains Mono", monospace', color: brand.accent, background: `${brand.accent}1A` }}
                >
                  {brand.category}
                </span>
                <p className="text-white font-semibold text-sm">{brand.tagline}</p>
                <p className="text-white/60 text-sm leading-relaxed">{brand.description}</p>
              </div>
            </AnimatedSection>
          ))}
        </div>
      </div>
    </section>
  );
}
