import { ArrowUpRight } from 'lucide-react';
import AnimatedSection from '../AnimatedSection';
import Wordmark from '../Wordmark';
import { BRANDS, accentText } from '../../content';
import { useRouter } from '../../router';
import { useTheme } from '../../theme';

const PAGE_PATH: Record<string, string> = {
  arenahub: '/arenahub',
  'mk-core': '/mk-core',
  'mk-scale': '/mk-scale',
  'mk-sport-store': '/mk-sport-store',
};

export default function Brands() {
  const { navigate } = useRouter();
  const { theme } = useTheme();

  return (
    <section id="operacoes" className="gm-themed py-24" style={{ background: 'var(--gm-bg)' }}>
      <div className="max-w-6xl mx-auto px-4 md:px-6">
        <AnimatedSection className="text-center mb-16">
          <span
            className="text-xs text-brand-red uppercase tracking-widest"
            style={{ fontFamily: '"JetBrains Mono", monospace' }}
          >
            // NOSSAS OPERAÇÕES
          </span>
          <h2
            className="text-4xl md:text-5xl font-black italic uppercase gm-text mt-4 leading-tight"
            style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em' }}
          >
            Cada operação resolve<br />
            <span className="text-brand-red">um problema diferente.</span>
          </h2>
        </AnimatedSection>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {BRANDS.map((brand, i) => {
            const internalPath = PAGE_PATH[brand.slug];
            function open() {
              if (internalPath) navigate(internalPath);
              else if (brand.href) window.open(brand.href, '_blank', 'noopener,noreferrer');
            }
            return (
              <AnimatedSection key={brand.slug} delay={i * 0.08}>
                <button
                  type="button"
                  onClick={open}
                  className="group w-full text-left h-full p-7 rounded-2xl border gm-border gm-surface hover:gm-surface-2 transition-all flex flex-col gap-4"
                >
                  <div className="flex items-center justify-between">
                    <Wordmark brand={brand} size="sm" />
                    <ArrowUpRight size={20} className="gm-text-40 group-hover:gm-text transition-colors shrink-0" />
                  </div>
                  <span
                    className="text-[10px] uppercase tracking-widest w-fit px-2 py-1 rounded-full"
                    style={{ fontFamily: '"JetBrains Mono", monospace', color: accentText(brand, theme), background: `${brand.accent}1A` }}
                  >
                    {brand.category}
                  </span>
                  <p className="gm-text font-semibold text-sm">{brand.tagline}</p>
                  <p className="gm-text-60 text-sm leading-relaxed">{brand.description}</p>
                </button>
              </AnimatedSection>
            );
          })}
        </div>
      </div>
    </section>
  );
}
