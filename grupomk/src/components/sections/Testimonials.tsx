import { Quote } from 'lucide-react';
import AnimatedSection from '../AnimatedSection';
import { TESTIMONIALS, BRANDS, accentText } from '../../content';
import { useTheme } from '../../theme';

// Depoimentos por operação — os marcados "exemplo" em content.ts
// (placeholder: true) ainda não são reais.
export default function Testimonials() {
  const { theme } = useTheme();

  return (
    <section id="depoimentos" className="gm-themed py-24 border-t gm-border" style={{ background: 'var(--gm-bg)' }}>
      <div className="max-w-6xl mx-auto px-4 md:px-6">
        <AnimatedSection className="text-center mb-10">
          <span
            className="text-xs text-brand-red uppercase tracking-widest"
            style={{ fontFamily: '"JetBrains Mono", monospace' }}
          >
            // QUEM JÁ USA
          </span>
          <h2
            className="text-4xl md:text-5xl font-black italic uppercase gm-text mt-4 leading-tight"
            style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em' }}
          >
            Depoimentos
          </h2>
        </AnimatedSection>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {TESTIMONIALS.map((t, i) => {
            const brand = BRANDS.find((b) => b.slug === t.brandSlug);
            return (
              <AnimatedSection key={i} delay={i * 0.1}>
                <div className={`h-full p-6 rounded-2xl border gm-surface flex flex-col gap-4 ${t.placeholder ? 'border-dashed gm-border-strong' : 'gm-border'}`}>
                  <Quote size={22} style={{ color: brand ? accentText(brand, theme) : '#B80000' }} className="opacity-70" />
                  <p className="gm-text-70 text-sm leading-relaxed italic flex-1">"{t.quote}"</p>
                  <div className="pt-3 border-t gm-border">
                    <p className="text-sm font-semibold gm-text">
                      {t.name}
                      {t.placeholder && <span className="gm-example font-normal"> (exemplo)</span>}
                    </p>
                    <p className="text-xs gm-text-40">{t.role}</p>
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
