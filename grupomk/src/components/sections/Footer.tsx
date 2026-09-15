import Logo from '../Logo';
import { LINKS, BRANDS } from '../../content';
import { useRouter } from '../../router';

const PAGE_PATH: Record<string, string> = {
  'mk-core': '/mk-core',
  'mk-scale': '/mk-scale',
  'mk-sport-store': '/mk-sport-store',
};

export default function Footer() {
  const year = new Date().getFullYear();
  const { navigate } = useRouter();

  return (
    <footer className="relative border-t border-white/8" style={{ background: '#0A0A0A' }}>
      <div
        className="absolute bottom-0 right-0 left-0 h-px bg-brand-red opacity-20"
        style={{ transform: 'skewX(-9deg)' }}
      />

      <div className="max-w-6xl mx-auto px-4 md:px-6 py-14">
        <div className="grid md:grid-cols-3 gap-10 mb-12">
          <div className="flex flex-col gap-4">
            <Logo size="md" onClick={() => navigate('/')} />
            <p className="text-white text-sm leading-relaxed max-w-xs">
              Grupo MK reúne operações de tecnologia, marketing e e-commerce sob um mesmo time.
            </p>
          </div>

          <div>
            <p
              className="text-[10px] text-white uppercase tracking-widest mb-4"
              style={{ fontFamily: '"JetBrains Mono", monospace' }}
            >
              Operações
            </p>
            <ul className="flex flex-col gap-2.5">
              {BRANDS.map((b) => {
                const internalPath = PAGE_PATH[b.slug];
                return (
                  <li key={b.slug}>
                    {internalPath ? (
                      <button onClick={() => navigate(internalPath)} className="text-sm text-white hover:text-white transition-colors">
                        {b.name}
                      </button>
                    ) : b.href ? (
                      <a href={b.href} target="_blank" rel="noopener noreferrer" className="text-sm text-white hover:text-white transition-colors">
                        {b.name}
                      </a>
                    ) : (
                      <span className="text-sm text-white/60">{b.name}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          <div>
            <p
              className="text-[10px] text-white uppercase tracking-widest mb-4"
              style={{ fontFamily: '"JetBrains Mono", monospace' }}
            >
              Contato
            </p>
            <div className="flex flex-col gap-3">
              <a
                href={LINKS.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-white hover:text-white transition-colors"
              >
                WhatsApp
              </a>
              <a
                href={`mailto:${LINKS.email}`}
                className="text-sm text-white hover:text-white transition-colors"
              >
                {LINKS.email}
              </a>
              <a
                href="https://www.instagram.com/mksistemas.com.br/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-sm text-white hover:text-white transition-colors"
              >
                <span className="text-brand-red text-xs font-bold">IG</span>
                {LINKS.instagram}
              </a>
            </div>
          </div>
        </div>

        <div className="border-t border-white/8 pt-8 flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-xs text-white">
            © {year} Grupo MK. Todos os direitos reservados.
          </p>
          <div className="flex items-center gap-1 text-xs text-white">
            <span>Feito com</span>
            <span className="text-brand-red">♥</span>
            <span>pelo Grupo MK</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
