import { MessageCircle, Check, X, AlertTriangle, Quote, TrendingUp, Clock, Users, Calendar, Receipt, DollarSign, BarChart2, UtensilsCrossed, CalendarCheck, MessageCircle as MessageCircleIcon, Repeat, Tag } from 'lucide-react';
import AnimatedSection from '../components/AnimatedSection';
import Wordmark from '../components/Wordmark';
import { BRANDS, RESULTS, TESTIMONIALS, LINKS } from '../content';
import { PROBLEMS, HOW_IT_WORKS, FEATURES, BENEFITS, FAQ_ITEMS } from '../arenahubContent';

const FEATURE_ICONS: Record<string, React.ElementType> = {
  Calendar, Receipt, DollarSign, BarChart2, UtensilsCrossed, CalendarCheck,
  MessageCircle: MessageCircleIcon, Repeat, Users, Tag,
};

const BENEFIT_ICONS: Record<string, React.ElementType> = { TrendingUp, Clock, Users };

export default function ArenaHub() {
  const brand = BRANDS.find((b) => b.slug === 'arenahub')!;
  const results = RESULTS.filter((r) => r.brandSlug === 'arenahub');
  const testimonials = TESTIMONIALS.filter((t) => t.brandSlug === 'arenahub');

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
            <span className="text-xs uppercase tracking-widest" style={{ fontFamily: '"JetBrains Mono", monospace', color: brand.accent }}>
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
                href={LINKS.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-white font-semibold px-7 py-3.5 rounded transition-opacity hover:opacity-90 text-base"
                style={{ background: brand.accent, color: brand.ctaText }}
              >
                <MessageCircle size={18} />
                Falar sobre o ArenaHub
              </a>
            </div>
          </AnimatedSection>
        </div>
      </section>

      {/* Problema */}
      <section className="py-16 border-t border-white/8">
        <div className="max-w-2xl mx-auto px-4 md:px-6 text-center md:text-left">
          <AnimatedSection>
            <span className="text-xs uppercase tracking-widest" style={{ fontFamily: '"JetBrains Mono", monospace', color: brand.accent }}>
              // HOJE
            </span>
            <h2 className="text-3xl md:text-4xl font-black italic uppercase text-white mt-4 mb-8 leading-tight" style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em' }}>
              Caderno + grupo de WhatsApp<br />dá nisso:
            </h2>
          </AnimatedSection>
          <div className="space-y-3">
            {PROBLEMS.map((p, i) => (
              <AnimatedSection key={i} delay={0.08 + i * 0.06}>
                <div className="flex items-start gap-4 p-4 rounded-lg border border-white/8 bg-white/[0.02] text-left">
                  <div className="w-6 h-6 rounded-full bg-red-500/15 flex items-center justify-center shrink-0 mt-0.5">
                    <X size={13} className="text-red-400" />
                  </div>
                  <p className="text-white text-base leading-snug">{p}</p>
                </div>
              </AnimatedSection>
            ))}
          </div>
        </div>
      </section>

      {/* Como funciona */}
      <section className="py-16 border-t border-white/8">
        <div className="max-w-5xl mx-auto px-4 md:px-6">
          <AnimatedSection className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-black italic uppercase text-white leading-tight" style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em' }}>
              Três passos. Você já está rodando.
            </h2>
          </AnimatedSection>
          <div className="grid md:grid-cols-3 gap-5">
            {HOW_IT_WORKS.map((step, i) => (
              <AnimatedSection key={step.step} delay={i * 0.1}>
                <div className="flex flex-col gap-3 p-6 rounded-xl border border-white/10 bg-white/[0.03] h-full">
                  <span className="text-3xl font-black italic leading-none" style={{ fontFamily: '"Archivo", sans-serif', color: brand.accent }}>
                    {step.step}
                  </span>
                  <h3 className="text-lg font-black italic uppercase text-white" style={{ fontFamily: '"Archivo", sans-serif' }}>
                    {step.title}
                  </h3>
                  <p className="text-white/60 text-sm leading-relaxed">{step.description}</p>
                </div>
              </AnimatedSection>
            ))}
          </div>
        </div>
      </section>

      {/* Funcionalidades */}
      <section className="py-16 border-t border-white/8">
        <div className="max-w-5xl mx-auto px-4 md:px-6">
          <AnimatedSection className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-black italic uppercase text-white leading-tight" style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em' }}>
              Tudo que sua arena precisa. Num lugar só.
            </h2>
          </AnimatedSection>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {FEATURES.map((f, i) => {
              const Icon = FEATURE_ICONS[f.icon];
              return (
                <AnimatedSection key={f.title} delay={Math.floor(i / 3) * 0.08 + (i % 3) * 0.06}>
                  <div className="p-5 rounded-xl border border-white/8 bg-white/[0.02] h-full flex flex-col gap-3">
                    <div className="w-8 h-8 flex items-center justify-center rounded" style={{ background: `${brand.accent}1F` }}>
                      {Icon && <Icon size={16} style={{ color: brand.accent }} />}
                    </div>
                    <h3 className="text-base font-black italic uppercase text-white leading-tight" style={{ fontFamily: '"Archivo", sans-serif' }}>
                      {f.title}
                    </h3>
                    <p className="text-white/60 text-sm leading-snug">{f.description}</p>
                  </div>
                </AnimatedSection>
              );
            })}
          </div>
        </div>
      </section>

      {/* Resultado */}
      <section className="py-16 border-t border-white/8">
        <div className="max-w-5xl mx-auto px-4 md:px-6">
          <AnimatedSection className="text-center mb-12">
            <h2 className="text-3xl md:text-4xl font-black italic uppercase text-white leading-tight" style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em' }}>
              O que muda no seu negócio.
            </h2>
          </AnimatedSection>
          <div className="grid md:grid-cols-3 gap-5">
            {BENEFITS.map((b, i) => {
              const Icon = BENEFIT_ICONS[b.icon];
              return (
                <AnimatedSection key={b.title} delay={i * 0.1}>
                  <div className="flex flex-col h-full rounded-xl border border-white/10 overflow-hidden">
                    <div className="px-6 pt-7 pb-5 flex flex-col gap-1" style={{ background: 'rgba(255,255,255,0.03)' }}>
                      <div className="flex items-end gap-3 mb-1">
                        <span className="text-4xl font-black italic leading-none" style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em', color: brand.accent }}>
                          {b.stat}
                        </span>
                        {Icon && <Icon size={20} style={{ color: brand.accent, opacity: 0.6 }} className="mb-1" />}
                      </div>
                      <span className="text-[10px] text-white/60 uppercase tracking-widest" style={{ fontFamily: '"JetBrains Mono", monospace' }}>
                        {b.statLabel}
                      </span>
                    </div>
                    <div className="h-px w-full" style={{ background: `${brand.accent}33` }} />
                    <div className="px-6 py-5 flex flex-col gap-2 flex-1" style={{ background: 'rgba(0,0,0,0.15)' }}>
                      <h3 className="text-base font-black italic uppercase text-white leading-tight" style={{ fontFamily: '"Archivo", sans-serif' }}>
                        {b.title}
                      </h3>
                      <p className="text-white/60 text-sm leading-relaxed">{b.description}</p>
                    </div>
                  </div>
                </AnimatedSection>
              );
            })}
          </div>
        </div>
      </section>

      {/* Resultados adicionais (alguns exemplo) */}
      {results.length > 0 && (
        <section className="py-16 border-t border-white/8">
          <div className="max-w-3xl mx-auto px-4 md:px-6">
            {results.some((r) => r.placeholder) && (
              <AnimatedSection className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 mb-8">
                <AlertTriangle size={16} className="text-amber-400 shrink-0 mt-0.5" />
                <p className="text-xs text-amber-200/90 leading-relaxed">
                  Números marcados "exemplo" ainda não são reais — substitua pelo resultado real do ArenaHub antes de divulgar.
                </p>
              </AnimatedSection>
            )}
            <AnimatedSection delay={0.1} className="grid grid-cols-2 gap-4">
              {results.map((r, i) => (
                <div key={i} className="text-center p-5 rounded-xl border border-white/8 bg-white/[0.02]">
                  <p className="text-3xl font-black italic" style={{ fontFamily: '"Archivo", sans-serif', color: brand.accent }}>
                    {r.stat}
                  </p>
                  <p className="text-white/60 text-xs mt-2">
                    {r.label}
                    {r.placeholder && <span className="text-amber-400/80"> (exemplo)</span>}
                  </p>
                </div>
              ))}
            </AnimatedSection>
          </div>
        </section>
      )}

      {/* O que oferece (resumo em checklist) */}
      <section className="py-16 border-t border-white/8">
        <div className="max-w-4xl mx-auto px-4 md:px-6">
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

      {/* Depoimentos */}
      {testimonials.length > 0 && (
        <section className="py-16 border-t border-white/8">
          <div className="max-w-5xl mx-auto px-4 md:px-6">
            <AnimatedSection className="text-center mb-10">
              <h2 className="text-3xl md:text-4xl font-black italic uppercase text-white leading-tight" style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em' }}>
                Quem já usa
              </h2>
            </AnimatedSection>
            <div className="grid md:grid-cols-2 gap-5">
              {testimonials.map((t, i) => (
                <AnimatedSection key={i} delay={i * 0.1}>
                  <div className={`h-full p-6 rounded-2xl border bg-white/[0.02] flex flex-col gap-4 ${t.placeholder ? 'border-dashed border-white/15' : 'border-white/8'}`}>
                    <Quote size={22} style={{ color: brand.accent }} className="opacity-70" />
                    <p className="text-white/70 text-sm leading-relaxed italic flex-1">"{t.quote}"</p>
                    <div className="pt-3 border-t border-white/8">
                      <p className="text-sm font-semibold text-white">
                        {t.name}
                        {t.placeholder && <span className="text-amber-400/80 font-normal"> (exemplo)</span>}
                      </p>
                      <p className="text-xs text-white/40">{t.role}</p>
                    </div>
                  </div>
                </AnimatedSection>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* FAQ */}
      <section className="py-16 border-t border-white/8">
        <div className="max-w-3xl mx-auto px-4 md:px-6">
          <AnimatedSection className="text-center mb-10">
            <h2 className="text-3xl md:text-4xl font-black italic uppercase text-white leading-tight" style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em' }}>
              Perguntas frequentes
            </h2>
          </AnimatedSection>
          <div className="flex flex-col gap-3">
            {FAQ_ITEMS.map((f, i) => (
              <AnimatedSection key={f.question} delay={i * 0.06}>
                <div className="p-5 rounded-xl border border-white/8 bg-white/[0.02]">
                  <p className="text-sm font-semibold text-white mb-1.5">{f.question}</p>
                  <p className="text-sm text-white/60 leading-relaxed">{f.answer}</p>
                </div>
              </AnimatedSection>
            ))}
          </div>
        </div>
      </section>

      {/* CTA final */}
      <section className="py-20 border-t border-white/8">
        <div className="max-w-2xl mx-auto px-4 md:px-6 text-center">
          <AnimatedSection>
            <h2 className="text-3xl md:text-4xl font-black italic uppercase text-white leading-tight" style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em' }}>
              Quer ver o ArenaHub rodando na sua arena?
            </h2>
            <a
              href={LINKS.whatsapp}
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
