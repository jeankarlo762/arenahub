import { AlertTriangle, MessageCircle, Quote, Check } from 'lucide-react';
import AnimatedSection from '../components/AnimatedSection';
import Wordmark from '../components/Wordmark';
import { BRANDS, RESULTS, TESTIMONIALS, LINKS } from '../content';

// Página dedicada de uma marca do grupo (aba própria) — ArenaHub já tem site
// próprio (href externo), então não usa este template.
export default function BrandPage({ slug }: { slug: string }) {
  const brand = BRANDS.find((b) => b.slug === slug);
  if (!brand) return null;

  const results = RESULTS.filter((r) => r.brandSlug === slug);
  const testimonial = TESTIMONIALS.find((t) => t.brandSlug === slug);

  return (
    <div style={{ background: brand.pageBg }}>
      {/* Hero */}
      <section className="relative pt-32 pb-20 md:pt-44 md:pb-24 overflow-hidden">
        <div
          className="absolute -top-40 -right-40 w-[560px] h-[560px] rounded-full opacity-[0.12] blur-3xl pointer-events-none"
          style={{ background: brand.accent }}
        />
        <div className="relative max-w-4xl mx-auto px-4 md:px-6 text-center">
          <AnimatedSection>
            <span
              className="text-xs uppercase tracking-widest"
              style={{ fontFamily: '"JetBrains Mono", monospace', color: brand.accent }}
            >
              // {brand.category}
            </span>
            <div className="mt-4 flex justify-center">
              <Wordmark brand={brand} size="xl" />
            </div>
            <p className="text-white/70 text-base md:text-lg max-w-2xl mx-auto mt-6 leading-relaxed">
              {brand.description}
            </p>
            <div className="flex items-center justify-center gap-3 mt-9">
              <a
                href={brand.href ?? LINKS.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-white font-semibold px-7 py-3.5 rounded transition-opacity hover:opacity-90 text-base"
                style={{ background: brand.accent, color: brand.ctaText }}
              >
                <MessageCircle size={18} />
                Falar sobre {brand.name}
              </a>
            </div>
          </AnimatedSection>
        </div>
      </section>

      {/* O que oferece */}
      <section className="py-16 border-t border-white/8">
        <div className="max-w-4xl mx-auto px-4 md:px-6">
          <AnimatedSection className="text-center mb-10">
            <h2
              className="text-2xl md:text-3xl font-black italic uppercase text-white"
              style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.02em' }}
            >
              O que a {brand.name} faz
            </h2>
          </AnimatedSection>
          <AnimatedSection delay={0.1} className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {brand.services.map((s) => (
              <div key={s} className="flex items-center gap-2 p-4 rounded-xl border border-white/8 bg-white/[0.02]">
                <Check size={15} style={{ color: brand.accent }} className="shrink-0" />
                <span className="text-sm text-white/80">{s}</span>
              </div>
            ))}
          </AnimatedSection>
        </div>
      </section>

      {/* Resultados (placeholder) */}
      {results.length > 0 && (
        <section className="py-16 border-t border-white/8">
          <div className="max-w-3xl mx-auto px-4 md:px-6">
            <AnimatedSection className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 mb-8">
              <AlertTriangle size={16} className="text-amber-400 shrink-0 mt-0.5" />
              <p className="text-xs text-amber-200/90 leading-relaxed">
                Números de exemplo — substitua pelos resultados reais da {brand.name} antes de divulgar.
              </p>
            </AnimatedSection>
            <AnimatedSection delay={0.1} className="grid grid-cols-2 gap-4">
              {results.map((r) => (
                <div key={r.label} className="text-center p-5 rounded-xl border border-white/8 bg-white/[0.02]">
                  <p className="text-3xl font-black italic" style={{ fontFamily: '"Archivo", sans-serif', color: brand.accent }}>
                    {r.stat}
                  </p>
                  <p className="text-white/60 text-xs mt-2">{r.label}</p>
                </div>
              ))}
            </AnimatedSection>
          </div>
        </section>
      )}

      {/* Depoimento (placeholder) */}
      {testimonial && (
        <section className="py-16 border-t border-white/8">
          <div className="max-w-2xl mx-auto px-4 md:px-6">
            <AnimatedSection>
              <div className="p-6 rounded-2xl border border-dashed border-white/15 bg-white/[0.02] flex flex-col gap-4">
                <Quote size={22} style={{ color: brand.accent }} className="opacity-70" />
                <p className="text-white/70 text-sm leading-relaxed italic">"{testimonial.quote}"</p>
                <div className="pt-3 border-t border-white/8">
                  <p className="text-sm font-semibold text-white">{testimonial.name}</p>
                  <p className="text-xs text-white/40">{testimonial.role}</p>
                </div>
              </div>
            </AnimatedSection>
          </div>
        </section>
      )}

      {/* CTA final */}
      <section className="py-20 border-t border-white/8">
        <div className="max-w-2xl mx-auto px-4 md:px-6 text-center">
          <AnimatedSection>
            <h2
              className="text-3xl md:text-4xl font-black italic uppercase text-white leading-tight"
              style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em' }}
            >
              Quer conversar sobre a {brand.name}?
            </h2>
            <a
              href={brand.href ?? LINKS.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-white font-semibold px-8 py-3.5 rounded mt-8 text-base transition-opacity hover:opacity-90"
              style={{ background: brand.accent, color: brand.ctaText }}
            >
              <MessageCircle size={18} />
              Falar com a gente
            </a>
          </AnimatedSection>
        </div>
      </section>
    </div>
  );
}
