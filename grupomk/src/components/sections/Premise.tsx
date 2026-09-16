import AnimatedSection from '../AnimatedSection';
import { PREMISE, BRANDS } from '../../content';
import { useRouter } from '../../router';

const PAGE_PATH: Record<string, string> = {
  arenahub: '/arenahub',
  'mk-core': '/mk-core',
  'mk-scale': '/mk-scale',
  'mk-sport-store': '/mk-sport-store',
};

export default function Premise() {
  const { navigate } = useRouter();

  return (
    <section className="gm-themed py-20 border-t gm-border" style={{ background: 'var(--gm-bg)' }}>
      <div className="max-w-4xl mx-auto px-4 md:px-6 text-center">
        <AnimatedSection>
          <p className="gm-text/80 text-lg md:text-xl leading-relaxed max-w-2xl mx-auto">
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
                  className="group w-full h-full flex flex-col items-center gap-2 p-5 rounded-2xl border gm-border gm-surface hover:gm-surface-2 transition-all"
                >
                  <span
                    className="text-lg font-black italic uppercase group-hover:opacity-80 transition-opacity"
                    style={{ fontFamily: '"Archivo", sans-serif', color: brand.accent }}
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
