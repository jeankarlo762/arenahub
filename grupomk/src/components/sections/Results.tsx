import AnimatedSection from '../AnimatedSection';
import { RESULTS, BRANDS, accentText } from '../../content';
import { useTheme } from '../../theme';

// Seção de resultados por operação, uma coluna por marca — os números
// marcados "exemplo" em content.ts (placeholder: true) ainda não são
// reais; os demais já são números publicados hoje pela operação.
export default function Results() {
  const { theme } = useTheme();

  return (
    <section id="cases" className="gm-themed py-24 border-t gm-border" style={{ background: 'var(--gm-bg)' }}>
      <div className="max-w-6xl mx-auto px-4 md:px-6">
        <AnimatedSection className="text-center mb-14">
          <span
            className="text-xs text-brand-red uppercase tracking-widest"
            style={{ fontFamily: '"JetBrains Mono", monospace' }}
          >
            // CASES & RESULTADOS
          </span>
          <h2
            className="text-[2rem] min-[380px]:text-4xl md:text-5xl font-black italic uppercase gm-text mt-4 leading-tight"
            style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em' }}
          >
            O que cada operação<br />
            <span className="text-brand-red">entrega.</span>
          </h2>
        </AnimatedSection>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {BRANDS.map((brand, i) => {
            const results = RESULTS.filter((r) => r.brandSlug === brand.slug);
            if (results.length === 0) return null;
            return (
              <AnimatedSection key={brand.slug} delay={i * 0.08}>
                <div className="h-full rounded-xl border gm-border gm-surface overflow-hidden flex flex-col">
                  <div className="px-4 py-3 border-b gm-border">
                    <span
                      className="text-[10px] uppercase tracking-widest font-semibold"
                      style={{ fontFamily: '"JetBrains Mono", monospace', color: accentText(brand, theme) }}
                    >
                      {brand.name}
                    </span>
                  </div>
                  <div className="flex flex-col flex-1">
                    {results.map((r, j) => (
                      <div
                        key={r.label}
                        className={`p-4 text-center flex-1 flex flex-col justify-center ${j > 0 ? 'border-t gm-border' : ''}`}
                      >
                        <p
                          className="text-2xl md:text-3xl font-black italic"
                          style={{ fontFamily: '"Archivo", sans-serif', color: accentText(brand, theme) }}
                        >
                          {r.stat}
                        </p>
                        <p className="gm-text-60 text-xs mt-2 leading-snug">
                          {r.label}
                          {r.placeholder && <span className="gm-example"> (exemplo)</span>}
                        </p>
                      </div>
                    ))}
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
