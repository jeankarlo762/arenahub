import AnimatedSection from '../AnimatedSection';
import { PREMISE, BRANDS, accentText } from '../../content';
import { useRouter } from '../../router';
import { useTheme } from '../../theme';

const PAGE_PATH: Record<string, string> = {
  arenahub: '/arenahub',
  'mk-core': '/mk-core',
  'mk-scale': '/mk-scale',
  'mk-sport-store': '/mk-sport-store',
};

export default function Premise() {
  const { navigate } = useRouter();
  const { theme } = useTheme();

  return (
    <section className="gm-themed py-20 border-t gm-border" style={{ background: 'var(--gm-bg)' }}>
      <div className="max-w-4xl mx-auto px-4 md:px-6 text-center">
        <AnimatedSection>
          <p className="gm-text-70 text-lg md:text-xl leading-relaxed max-w-2xl mx-auto">
            {PREMISE.statement}
          </p>
        </AnimatedSection>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-12">
          {PREMISE.pillars.map((p, i) => {
            const brand = BRANDS.find((b) => b.slug === p.brandSlug)!;
            return (
              <AnimatedSection key={p.word} delay={i * 0.08}>
                <button
                  onClick={() => navigate(PAGE_PATH[p.brandSlug])}
                  className="group w-full h-full flex flex-col items-center gap-2 p-3 sm:p-5 rounded-2xl border-2 gm-surface hover:gm-surface-2 transition-all overflow-hidden"
                  style={{ borderColor: theme === 'light' ? 'rgba(10,10,10,0.65)' : 'rgba(255,255,255,0.25)' }}
                >
                  <span
                    className="font-black italic uppercase text-center leading-tight group-hover:opacity-80 transition-opacity"
                    style={{ fontFamily: '"Archivo", sans-serif', color: accentText(brand, theme), fontSize: 'clamp(0.9rem, 4vw, 1.125rem)' }}
                  >
                    {p.word}
                  </span>
                  <span className="text-[10px] gm-text-40 uppercase tracking-widest" style={{ fontFamily: '"JetBrains Mono", monospace' }}>
                    {brand.name}
                  </span>
                </button>
              </AnimatedSection>
            );
          })}
        </div>
      </div>
    </section>
  );
}
