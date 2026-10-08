import { MessageCircle } from 'lucide-react';
import AnimatedSection from '../AnimatedSection';
import { LINKS } from '../../content';

export default function FinalCTA() {
  return (
    <section id="contato" className="gm-themed py-24 border-t gm-border" style={{ background: 'var(--gm-bg)' }}>
      <div className="max-w-3xl mx-auto px-4 md:px-6 text-center">
        <AnimatedSection>
          <h2
            className="text-[2rem] min-[380px]:text-4xl md:text-5xl font-black italic uppercase gm-text leading-tight"
            style={{ fontFamily: '"Archivo", sans-serif', letterSpacing: '-0.03em' }}
          >
            Quer saber qual operação<br />
            <span className="text-brand-red">resolve o seu problema?</span>
          </h2>
          <p className="gm-text-70 text-base mt-5">
            Fala com a gente — te dizemos direto se faz sentido pro seu negócio.
          </p>
          <a
            href={LINKS.whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 bg-brand-red text-white font-semibold px-8 py-3.5 rounded hover:bg-[#8F0000] transition-colors text-base mt-8"
          >
            <MessageCircle size={18} />
            Falar com especialista
          </a>
        </AnimatedSection>
      </div>
    </section>
  );
}
