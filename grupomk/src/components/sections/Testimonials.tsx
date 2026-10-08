import { Quote } from 'lucide-react';
import AnimatedSection from '../AnimatedSection';
import { TESTIMONIALS, BRANDS, accentText, type Testimonial } from '../../content';
import { useTheme } from '../../theme';

// Cada metade da trilha precisa ser mais larga que a tela pra o loop não mostrar
// espaço vazio; com poucos depoimentos, a lista é repetida até ter ao menos isso.
const MIN_CARDS_PER_HALF = 8;
const SECONDS_PER_CARD = 9;

function Card({ t }: { t: Testimonial }) {
  const { theme } = useTheme();
  const brand = BRANDS.find((b) => b.slug === t.brandSlug);
  return (
    <div className="w-[300px] sm:w-[360px] shrink-0 mr-5 p-6 rounded-2xl border gm-border gm-surface flex flex-col gap-4">
      <Quote size={22} style={{ color: brand ? accentText(brand, theme) : '#B80000' }} className="opacity-70" />
      <p className="gm-text-70 text-sm leading-relaxed italic flex-1">"{t.quote}"</p>
      <div className="pt-3 border-t gm-border">
        <p className="text-sm font-semibold gm-text">{t.name}</p>
        <p className="text-xs gm-text-40">{t.role}</p>
      </div>
    </div>
  );
}

// Depoimentos reais por operação — os marcados "exemplo" em content.ts
// (placeholder: true) não aparecem aqui até virem depoimentos de verdade.
// Carrossel infinito: a trilha tem duas metades idênticas e anda -50% em loop.
export default function Testimonials() {
  const real = TESTIMONIALS.filter((t) => !t.placeholder);
  if (real.length === 0) return null;

  const copies = Math.ceil(MIN_CARDS_PER_HALF / real.length);
  const half = Array.from({ length: copies }, () => real).flat();

  return (
    <section id="depoimentos" className="gm-themed py-24 border-t gm-border overflow-hidden" style={{ background: 'var(--gm-bg)' }}>
      <AnimatedSection className="text-center mb-12 px-4">
        <span className="text-xs text-brand-red uppercase tracking-widest" style={{ fontFamily: '"JetBrains Mono", monospace' }}>
          // QUEM JÁ USA
        </span>
        <h2
          className="text-[2rem] min-[380px]:text-4xl md:text-5xl font-black italic uppercase gm-text mt-4 leading-tight"
          style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em' }}
        >
          Depoimentos
        </h2>
      </AnimatedSection>

      <div className="gm-marquee" role="region" aria-label="Depoimentos de clientes">
        <div className="gm-marquee-track" style={{ animationDuration: `${half.length * SECONDS_PER_CARD}s` }}>
          {half.map((t, i) => (
            <Card key={`a${i}`} t={t} />
          ))}
          {half.map((t, i) => (
            <div key={`b${i}`} aria-hidden="true" className="contents">
              <Card t={t} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
