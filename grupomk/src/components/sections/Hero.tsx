import { MessageCircle } from 'lucide-react';
import AnimatedSection from '../AnimatedSection';
import { LINKS } from '../../content';

export default function Hero() {
  return (
    <section className="gm-themed relative pt-32 pb-20 md:pt-44 md:pb-28 overflow-hidden" style={{ background: 'var(--gm-bg)' }}>
      <div
        className="absolute -top-32 -right-32 w-[520px] h-[520px] rounded-full opacity-[0.08] blur-3xl"
        style={{ background: '#B80000' }}
      />

      <div className="relative max-w-6xl mx-auto px-4 md:px-6 text-center">
        <AnimatedSection>
          <span
            className="text-xs text-brand-red uppercase tracking-widest"
            style={{ fontFamily: '"JetBrains Mono", monospace' }}
          >
            // GRUPO MK
          </span>
          <h1
            className="text-5xl md:text-7xl font-black italic uppercase gm-text mt-4 leading-[1.05]"
            style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em' }}
          >
            Quatro operações.<br />
            <span className="text-brand-red">Um só grupo.</span>
          </h1>
          <p className="gm-text-70 text-base md:text-lg max-w-2xl mx-auto mt-6 leading-relaxed">
            Do software que roda a operação de uma arena esportiva ao tráfego pago que enche a agenda de um cliente —
            o Grupo MK constrói e opera produtos digitais de ponta a ponta.
          </p>
          <div className="flex items-center justify-center gap-3 mt-9">
            <a
              href={LINKS.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 bg-brand-red text-white font-semibold px-7 py-3.5 rounded hover:bg-[#8F0000] transition-colors text-base"
            >
              <MessageCircle size={18} />
              Falar com a gente
            </a>
          </div>
        </AnimatedSection>
      </div>
    </section>
  );
}
