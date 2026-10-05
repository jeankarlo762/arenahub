import { MessageCircle, Quote, Check } from 'lucide-react';
import AnimatedSection from '../components/AnimatedSection';
import Wordmark from '../components/Wordmark';
import { BRANDS, RESULTS, TESTIMONIALS, LINKS, accentText, pageBg } from '../content';
import { useTheme } from '../theme';

// Página dedicada de uma marca do grupo (aba própria) — ArenaHub e MK Core
// já têm páginas próprias mais ricas, então este template hoje atende
// MK Scale e MK Sport Store.
export default function BrandPage({ slug }: { slug: string }) {
  const brand = BRANDS.find((b) => b.slug === slug);
  const { theme } = useTheme();
  if (!brand) return null;

  const results = RESULTS.filter((r) => r.brandSlug === slug);
  const testimonials = TESTIMONIALS.filter((t) => t.brandSlug === slug && !t.placeholder);
  const accent = accentText(brand, theme);

  return (
    <div style={{ background: pageBg(brand, theme) }}>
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
              style={{ fontFamily: '"JetBrains Mono", monospace', color: accent }}
            >
              // {brand.category}
            </span>
            <div className="mt-4 flex justify-center">
              <Wordmark brand={brand} size="xl" />
            </div>
            <p className="gm-text-70 text-base md:text-lg max-w-2xl mx-auto mt-6 leading-relaxed">
              {brand.description}
            </p>
            <div className="flex items-center justify-center gap-3 mt-9">
              <a
                href={brand.href ?? LINKS.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 font-semibold px-7 py-3.5 rounded transition-opacity hover:opacity-90 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{ background: brand.accent, color: brand.ctaText, outlineColor: brand.accent }}
              >
                <MessageCircle size={18} />
                Falar sobre {brand.name}
              </a>
            </div>
          </AnimatedSection>
        </div>
      </section>

      {/* O que oferece */}
      <section className="py-16 border-t gm-border">
        <div className="max-w-4xl mx-auto px-4 md:px-6">
          <AnimatedSection className="text-center mb-10">
            <h2
              className="text-2xl md:text-3xl font-black italic uppercase gm-text"
              style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.02em' }}
            >
              O que a {brand.name} faz
            </h2>
          </AnimatedSection>
          <AnimatedSection delay={0.1} className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {brand.services.map((s) => (
              <div key={s} className="flex items-center gap-2 p-4 rounded-xl border gm-border gm-surface">
                <Check size={15} style={{ color: accent }} className="shrink-0" />
                <span className="text-sm gm-text-70">{s}</span>
              </div>
            ))}
          </AnimatedSection>
        </div>
      </section>

      {/* Resultados */}
      {results.length > 0 && (
        <section className="py-16 border-t gm-border">
          <div className="max-w-3xl mx-auto px-4 md:px-6">
            <AnimatedSection className="grid grid-cols-2 gap-4">
              {results.map((r) => (
                <div key={r.label} className="text-center p-5 rounded-xl border gm-border gm-surface">
                  <p className="text-3xl font-black italic" style={{ fontFamily: '"Archivo", sans-serif', color: accent }}>
                    {r.stat}
                  </p>
                  <p className="gm-text-60 text-xs mt-2">
                    {r.label}
                    {r.placeholder && <span className="gm-example"> (exemplo)</span>}
                  </p>
                </div>
              ))}
            </AnimatedSection>
          </div>
        </section>
      )}

      {/* Depoimentos */}
      {testimonials.length > 0 && (
        <section className="py-16 border-t gm-border">
          <div className="max-w-4xl mx-auto px-4 md:px-6">
            <AnimatedSection className={`grid gap-5 ${testimonials.length > 1 ? 'md:grid-cols-2' : 'max-w-2xl mx-auto'}`}>
              {testimonials.map((testimonial, i) => (
                <div
                  key={i}
                  className={`p-6 rounded-2xl gm-surface flex flex-col gap-4 border ${testimonial.placeholder ? 'border-dashed gm-border-strong' : 'gm-border'}`}
                >
                  <Quote size={22} style={{ color: accent }} className="opacity-70" />
                  <p className="gm-text-70 text-sm leading-relaxed italic">"{testimonial.quote}"</p>
                  <div className="pt-3 border-t gm-border">
                    <p className="text-sm font-semibold gm-text">
                      {testimonial.name}
                      {testimonial.placeholder && <span className="gm-example font-normal"> (exemplo)</span>}
                    </p>
                    <p className="text-xs gm-text-40">{testimonial.role}</p>
                  </div>
                </div>
              ))}
            </AnimatedSection>
          </div>
        </section>
      )}

      {/* CTA final */}
      <section className="py-20 border-t gm-border">
        <div className="max-w-2xl mx-auto px-4 md:px-6 text-center">
          <AnimatedSection>
            <h2
              className="text-3xl md:text-4xl font-black italic uppercase gm-text leading-tight"
              style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em' }}
            >
              Quer conversar sobre a {brand.name}?
            </h2>
            <a
              href={brand.href ?? LINKS.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 font-semibold px-8 py-3.5 rounded mt-8 text-base transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{ background: brand.accent, color: brand.ctaText, outlineColor: brand.accent }}
            >
              <MessageCircle size={18} />
              Falar com especialista
            </a>
          </AnimatedSection>
        </div>
      </section>
    </div>
  );
}
