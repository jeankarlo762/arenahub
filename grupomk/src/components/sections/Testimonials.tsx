import { Quote, AlertTriangle } from 'lucide-react';
import AnimatedSection from '../AnimatedSection';
import { TESTIMONIALS, BRANDS } from '../../content';

// Depoimentos PLACEHOLDER (ver content.ts) — marcados como exemplo na tela
// de propósito, até serem substituídos por depoimentos reais de clientes.
export default function Testimonials() {
  return (
    <section id="depoimentos" className="py-24 border-t border-white/8" style={{ background: '#0A0A0A' }}>
      <div className="max-w-6xl mx-auto px-4 md:px-6">
        <AnimatedSection className="text-center mb-10">
          <span
            className="text-xs text-brand-red uppercase tracking-widest"
            style={{ fontFamily: '"JetBrains Mono", monospace' }}
          >
            // QUEM JÁ USA
          </span>
          <h2
            className="text-4xl md:text-5xl font-black italic uppercase text-white mt-4 leading-tight"
            style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em' }}
          >
            Depoimentos
          </h2>
        </AnimatedSection>

        <AnimatedSection delay={0.1} className="max-w-xl mx-auto mb-12 flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3">
          <AlertTriangle size={16} className="text-amber-400 shrink-0 mt-0.5" />
          <p className="text-xs text-amber-200/90 leading-relaxed">
            Depoimentos de exemplo — substitua pelos depoimentos reais de clientes antes de publicar.
          </p>
        </AnimatedSection>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {TESTIMONIALS.map((t, i) => {
            const brand = BRANDS.find((b) => b.slug === t.brandSlug);
            return (
              <AnimatedSection key={i} delay={i * 0.1}>
                <div className="h-full p-6 rounded-2xl border border-dashed border-white/15 bg-white/[0.02] flex flex-col gap-4">
                  <Quote size={22} style={{ color: brand?.accent ?? '#B80000' }} className="opacity-60" />
                  <p className="text-white/70 text-sm leading-relaxed italic flex-1">"{t.quote}"</p>
                  <div className="pt-3 border-t border-white/8">
                    <p className="text-sm font-semibold text-white">{t.name}</p>
                    <p className="text-xs text-white/40">{t.role}</p>
                  </div>
                </div>
              </AnimatedSection>
            );
          })}
        </div>
      </div>
    </section>
  );
}
