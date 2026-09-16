import { motion } from 'framer-motion';
import { Globe, Database, Palette, Bot, Sparkles, Rocket, MessageCircle } from 'lucide-react';
import AnimatedSection from '../components/AnimatedSection';
import { BRANDS, RESULTS, TESTIMONIALS, LINKS, accentText, pageBg } from '../content';
import { useTheme } from '../theme';

// Página dedicada da MK Core — não usa o template genérico BrandPage.
// Paleta e copy vêm de content.ts (Brand "mk-core"), tratadas como fonte
// da verdade: pageBg/pageBgLight, accent #22D3EE, ctaText #0A0A0A.
// Todas as cores abaixo são derivadas do tema ativo (useTheme) em vez de
// fixas, pra funcionar em claro e escuro.

const SERVICE_DETAIL: Record<string, { icon: typeof Globe; blurb: string; featured?: boolean }> = {
  'CRMs personalizados': {
    icon: Database,
    blurb: 'Sistemas de gestão feitos do zero para o seu processo de vendas, estoque e equipe.',
    featured: true,
  },
  'Sites e landing pages': {
    icon: Globe,
    blurb: 'Páginas rápidas, bonitas e integradas aos seus sistemas.',
  },
  'Identidade visual': {
    icon: Palette,
    blurb: 'Logo, paleta e padrão visual para sua marca se destacar.',
  },
  'Automação com IA': {
    icon: Bot,
    blurb: 'Tarefas repetitivas resolvidas no automático, com mais tempo pra vender.',
  },
  'Agentes de IA': {
    icon: Sparkles,
    blurb: 'Assistentes inteligentes que atendem, qualificam e ajudam seus clientes.',
  },
  'SaaS': {
    icon: Rocket,
    blurb: 'Desenvolvimento de plataformas digitais próprias, do conceito ao lançamento.',
  },
};

const INK = '#0A0A0A';
const ACCENT = '#22D3EE'; // usado só como FUNDO (botão, badge) — mesmo valor nos dois temas

export default function MkCore() {
  const brand = BRANDS.find((b) => b.slug === 'mk-core')!;
  const results = RESULTS.filter((r) => r.brandSlug === 'mk-core');
  const testimonial = TESTIMONIALS.find((t) => t.brandSlug === 'mk-core');
  const services = brand.services.map((s) => ({ name: s, ...SERVICE_DETAIL[s] })).filter((s) => s.icon);

  const { theme } = useTheme();
  const light = theme === 'light';
  const BG = pageBg(brand, theme);
  const BG_ALT = light ? '#FFFFFF' : '#0B1329';
  const PAPER = light ? '#0A0A0A' : '#F8F8F8';
  const ACCENT_TEXT = accentText(brand, theme);
  const BORDER = light ? 'rgba(10,10,10,0.1)' : 'rgba(255,255,255,0.06)';
  const TEXT_60 = light ? 'rgba(10,10,10,0.62)' : 'rgba(248,248,248,0.6)';
  const TEXT_55 = light ? 'rgba(10,10,10,0.58)' : 'rgba(248,248,248,0.55)';
  const TEXT_40 = light ? 'rgba(10,10,10,0.45)' : 'rgba(248,248,248,0.4)';
  const SKEL_1 = light ? 'rgba(10,10,10,0.14)' : 'rgba(255,255,255,0.1)';
  const SKEL_2 = light ? 'rgba(10,10,10,0.07)' : 'rgba(255,255,255,0.05)';
  const SKEL_3 = light ? 'rgba(10,10,10,0.06)' : 'rgba(255,255,255,0.04)';
  const DOT = light ? 'rgba(10,10,10,0.18)' : 'rgba(248,248,248,0.15)';

  return (
    <div style={{ background: BG, color: PAPER }}>
      {/* Hero — assimétrico, left-aligned, construído em torno do produto real */}
      <section className="relative pt-32 pb-20 md:pt-40 md:pb-28 overflow-hidden">
        <div
          className="absolute top-0 right-0 w-[45%] h-full opacity-[0.15] pointer-events-none"
          style={{ background: `radial-gradient(ellipse at 70% 30%, ${ACCENT}, transparent 60%)` }}
        />
        <div className="relative max-w-6xl mx-auto px-4 md:px-6 grid lg:grid-cols-[1.1fr_0.9fr] gap-12 lg:gap-8 items-center">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.25, 0.1, 0.25, 1] }}
          >
            <p
              className="text-sm font-medium mb-5"
              style={{ color: ACCENT_TEXT, fontFamily: '"Inter", sans-serif' }}
            >
              MK Core — {brand.category}
            </p>
            <h1
              className="font-black uppercase leading-[1.15]"
              style={{ fontFamily: '"Archivo", sans-serif', fontSize: 'clamp(1.625rem, 2.8vw, 2.25rem)', letterSpacing: '-0.02em', color: PAPER }}
            >
              <span className="block">Presença Digital</span>
              <span className="block">Automação com IA</span>
              <span className="block">Agente IA para atendimento</span>
            </h1>
            <p className="mt-6 text-base md:text-lg max-w-[42rem]" style={{ color: PAPER, lineHeight: 1.7 }}>
              A frente de posicionamento digital do Grupo MK: site, automação e atendimento — pra quem precisa de uma operação online que converte, não só existe.
            </p>
            <motion.a
              href={LINKS.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 font-semibold px-7 py-3.5 rounded mt-9 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{ background: ACCENT, color: INK, outlineColor: ACCENT }}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              <MessageCircle size={18} />
              Falar com um especialista da MK Core
            </motion.a>
          </motion.div>

          {/* Mockup de site + indicador de automação — o elemento característico do produto */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, delay: 0.25, ease: [0.25, 0.1, 0.25, 1] }}
            className="relative"
          >
            <div
              className="rounded-xl overflow-hidden border"
              style={{ background: BG_ALT, borderColor: light ? 'rgba(14,116,144,0.25)' : 'rgba(34,211,238,0.18)', boxShadow: light ? '0 30px 60px -25px rgba(10,10,10,0.25)' : '0 30px 60px -20px rgba(6,11,26,0.8)' }}
            >
              <div className="flex items-center gap-1.5 px-4 py-3 border-b" style={{ borderColor: BORDER }}>
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: DOT }} />
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: DOT }} />
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: DOT }} />
                <div className="ml-3 flex-1 h-5 rounded" style={{ background: SKEL_3 }} />
              </div>
              <div className="p-6 flex flex-col gap-3">
                <div className="h-4 w-2/3 rounded" style={{ background: SKEL_1 }} />
                <div className="h-3 w-full rounded" style={{ background: SKEL_2 }} />
                <div className="h-3 w-5/6 rounded" style={{ background: SKEL_2 }} />
                <div className="grid grid-cols-3 gap-2 mt-2">
                  <div className="h-14 rounded" style={{ background: SKEL_2 }} />
                  <div className="h-14 rounded" style={{ background: SKEL_2 }} />
                  <div className="h-14 rounded" style={{ background: SKEL_2 }} />
                </div>
              </div>
            </div>

            {/* Bolha de automação */}
            <motion.div
              className="absolute -bottom-5 -left-5 flex items-center gap-2.5 pl-3 pr-4 py-2.5 rounded-full border"
              style={{ background: BG_ALT, borderColor: light ? 'rgba(14,116,144,0.35)' : 'rgba(34,211,238,0.35)', boxShadow: '0 12px 30px -10px rgba(34,211,238,0.35)' }}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.9 }}
            >
              <span className="relative flex w-2 h-2">
                <span className="absolute inline-flex h-full w-full rounded-full opacity-60 animate-ping" style={{ background: ACCENT_TEXT }} />
                <span className="relative inline-flex rounded-full w-2 h-2" style={{ background: ACCENT_TEXT }} />
              </span>
              <span className="text-xs font-medium" style={{ color: PAPER, fontFamily: '"Inter", sans-serif' }}>
                Atendimento automático ativo
              </span>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* O que fazemos — lista editorial com hierarquia, não grid de cards iguais */}
      <section className="py-20 border-t" style={{ borderColor: BORDER }}>
        <div className="max-w-4xl mx-auto px-4 md:px-6">
          <AnimatedSection>
            <h2
              className="font-black uppercase leading-tight mb-12"
              style={{ fontFamily: '"Archivo", sans-serif', fontSize: 'clamp(1.75rem, 3vw, 2.5rem)', letterSpacing: '-0.02em', color: PAPER }}
            >
              O que a MK Core faz
            </h2>
          </AnimatedSection>

          <div className="flex flex-col">
            {services.map((s, i) => {
              const Icon = s.icon;
              return (
                <AnimatedSection key={s.name} delay={i * 0.05}>
                  <div
                    className={`flex items-start gap-5 py-6 ${i > 0 ? 'border-t' : ''}`}
                    style={{ borderColor: BORDER }}
                  >
                    <div
                      className="shrink-0 flex items-center justify-center rounded-lg"
                      style={{
                        width: s.featured ? 56 : 44,
                        height: s.featured ? 56 : 44,
                        background: s.featured ? ACCENT : (light ? 'rgba(14,116,144,0.12)' : 'rgba(34,211,238,0.1)'),
                      }}
                    >
                      <Icon size={s.featured ? 26 : 20} style={{ color: s.featured ? INK : ACCENT_TEXT }} />
                    </div>
                    <div>
                      <h3
                        className="font-bold mb-1.5"
                        style={{
                          fontFamily: '"Inter", sans-serif',
                          fontSize: s.featured ? '1.375rem' : '1.125rem',
                          color: PAPER,
                        }}
                      >
                        {s.name}
                      </h3>
                      <p className="max-w-[42rem]" style={{ color: TEXT_60, lineHeight: 1.7, fontSize: s.featured ? '1rem' : '0.9375rem' }}>
                        {s.blurb}
                      </p>
                    </div>
                  </div>
                </AnimatedSection>
              );
            })}
          </div>
        </div>
      </section>

      {/* Prova — resultados + depoimento num bloco assimétrico só, peso por credibilidade */}
      {(results.length > 0 || testimonial) && (
        <section className="py-20 border-t" style={{ borderColor: BORDER }}>
          <div className="max-w-4xl mx-auto px-4 md:px-6">
            <AnimatedSection className="grid md:grid-cols-[0.9fr_1.1fr] gap-8 items-stretch">
              {results.length > 0 && (
                <div className="flex flex-col justify-center gap-8 p-8 rounded-xl border" style={{ background: BG_ALT, borderColor: BORDER }}>
                  {results.map((r) => (
                    <div key={r.label}>
                      <p
                        className="font-black leading-none"
                        style={{ fontFamily: '"Archivo", sans-serif', fontSize: '2.75rem', color: ACCENT_TEXT }}
                      >
                        {r.stat}
                      </p>
                      <p className="text-sm mt-2" style={{ color: TEXT_55 }}>
                        {r.label}
                        {r.placeholder && <span className="gm-example"> (exemplo)</span>}
                      </p>
                    </div>
                  ))}
                </div>
              )}
              {testimonial && (
                <div className="p-8 rounded-xl flex flex-col justify-center gap-5 border" style={{ background: BG_ALT, borderColor: BORDER }}>
                  <p className="text-lg md:text-xl leading-relaxed" style={{ color: PAPER, fontStyle: 'italic' }}>
                    "{testimonial.quote}"
                  </p>
                  <div>
                    <p className="text-sm font-semibold" style={{ color: PAPER }}>
                      {testimonial.name}
                      {testimonial.placeholder && <span className="gm-example" style={{ fontWeight: 400 }}> (exemplo)</span>}
                    </p>
                    <p className="text-xs mt-0.5" style={{ color: TEXT_40 }}>{testimonial.role}</p>
                  </div>
                </div>
              )}
            </AnimatedSection>
          </div>
        </section>
      )}

      {/* CTA final — barra compacta, não repete o hero */}
      <section className="py-16 border-t" style={{ borderColor: BORDER }}>
        <div className="max-w-4xl mx-auto px-4 md:px-6">
          <AnimatedSection>
            <div
              className="flex flex-col md:flex-row md:items-center md:justify-between gap-6 p-8 md:p-10 rounded-xl border"
              style={{ background: light ? `linear-gradient(120deg, #FFFFFF, ${BG})` : `linear-gradient(120deg, ${BG_ALT}, ${BG})`, borderColor: BORDER }}
            >
              <div>
                <h2
                  className="font-black uppercase leading-tight"
                  style={{ fontFamily: '"Archivo", sans-serif', fontSize: 'clamp(1.5rem, 2.5vw, 2rem)', color: PAPER }}
                >
                  Quer sua operação online convertendo de verdade?
                </h2>
                <p className="mt-2 text-sm md:text-base" style={{ color: TEXT_60 }}>
                  Conte o que sua empresa precisa — site, automação ou atendimento — e a gente diz o caminho certo.
                </p>
              </div>
              <a
                href={LINKS.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 font-semibold px-7 py-3.5 rounded text-base shrink-0 transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{ background: ACCENT, color: INK, outlineColor: ACCENT }}
              >
                <MessageCircle size={18} />
                Falar com um especialista da MK Core
              </a>
            </div>
          </AnimatedSection>
        </div>
      </section>
    </div>
  );
}
