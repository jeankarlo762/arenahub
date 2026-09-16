import { AlertTriangle } from 'lucide-react';
import AnimatedSection from '../AnimatedSection';
import { RESULTS, BRANDS } from '../../content';

// Seção de resultados por operação — os números abaixo são PLACEHOLDER
// (ver content.ts). Ficam marcados como "exemplo" na própria tela de
// propósito, até serem substituídos pelos números reais de cada operação.
export default function Results() {
  return (
    <section className="gm-themed py-24 border-t gm-border" style={{ background: 'var(--gm-bg)' }}>
      <div className="max-w-6xl mx-auto px-4 md:px-6">
        <AnimatedSection className="text-center mb-10">
          <span
            className="text-xs text-brand-red uppercase tracking-widest"
            style={{ fontFamily: '"JetBrains Mono", monospace' }}
          >
            // RESULTADOS
          </span>
          <h2
            className="text-4xl md:text-5xl font-black italic uppercase gm-text mt-4 leading-tight"
            style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em' }}
          >
            O que cada operação<br />
            <span className="text-brand-red">entrega.</span>
          </h2>
        </AnimatedSection>

        <AnimatedSection delay={0.1} className="max-w-xl mx-auto mb-12 flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3">
          <AlertTriangle size={16} className="text-amber-400 shrink-0 mt-0.5" />
          <p className="text-xs text-amber-200/90 leading-relaxed">
            Números marcados "exemplo" ainda não são reais — substitua pelo resultado real de cada operação antes de divulgar.
          </p>
        </AnimatedSection>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {RESULTS.map((r, i) => {
            const brand = BRANDS.find((b) => b.slug === r.brandSlug);
            return (
              <AnimatedSection key={`${r.brandSlug}-${i}`} delay={i * 0.05}>
                <div className="text-center p-5 rounded-xl border gm-border gm-surface h-full flex flex-col justify-between gap-2">
                  <div>
                    <p
                      className="text-3xl md:text-4xl font-black italic"
                      style={{ fontFamily: '"Archivo", sans-serif', color: brand?.accent ?? '#B80000' }}
                    >
                      {r.stat}
                    </p>
                    <p className="gm-text-60 text-xs mt-2 leading-snug">
                      {r.label}
                      {r.placeholder && <span className="text-amber-400/80"> (exemplo)</span>}
                    </p>
                  </div>
                  <span
                    className="text-[9px] uppercase tracking-widest gm-text-30 mt-2"
                    style={{ fontFamily: '"JetBrains Mono", monospace' }}
                  >
                    {brand?.name}
                  </span>
                </div>
              </AnimatedSection>
            );
          })}
        </div>
      </div>
    </section>
  );
}
