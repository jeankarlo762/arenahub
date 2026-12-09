import { useEffect, useState } from 'react';
import { Menu, X, Sun, Moon, LogIn, ArrowRight } from 'lucide-react';
import { ArenaHubLogo, ButtonLink, Container, GrupoMkLogo } from '../ui';
import { LINKS, NAV } from '../../content';
import { useTheme } from '../../theme';

function scrollTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggle } = useTheme();
  const dark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={toggle}
      className={`p-2 rounded-lg text-fg hover:bg-surface-hover transition-colors ${className}`}
      aria-label={dark ? 'Ativar modo claro' : 'Ativar modo escuro'}
      title={dark ? 'Modo claro' : 'Modo escuro'}
    >
      {dark ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  );
}

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  function go(id: string) {
    setOpen(false);
    scrollTo(id);
  }

  const solid = scrolled || open;

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-colors duration-300 border-b ${solid ? 'bg-nav/90 backdrop-blur-md border-line' : 'border-transparent'}`}
    >
      <Container className="flex items-center justify-between gap-6 h-16 max-w-7xl">
        <button type="button" onClick={() => go('inicio')} aria-label="Ir para o início">
          <GrupoMkLogo size={34} />
        </button>

        <nav className="hidden xl:flex items-center gap-5" aria-label="Seções">
          {NAV.map((l) => (
            <button key={l.id} type="button" onClick={() => go(l.id)} className="text-sm italic font-medium text-fg hover:text-mk-500 transition-colors whitespace-nowrap">
              {l.label}
            </button>
          ))}
        </nav>

        <div className="hidden xl:flex items-center gap-2">
          <ThemeToggle />
          <ButtonLink href={LINKS.app} variant="ghost" size="sm">
            <LogIn size={15} /> Entrar
          </ButtonLink>
          <ButtonLink href={LINKS.demo} size="sm">
            Agendar demonstração
          </ButtonLink>
        </div>

        <div className="xl:hidden flex items-center gap-1">
          <ThemeToggle />
          <button
            type="button"
            className="p-2 text-fg"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={open}
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </Container>

      {open && (
        <div className="xl:hidden border-t border-line bg-nav">
          <Container className="py-3 flex flex-col">
            {NAV.map((l) => (
              <button key={l.id} type="button" onClick={() => go(l.id)} className="text-left italic font-medium text-fg py-3 border-b border-line">
                {l.label}
              </button>
            ))}
            <div className="grid grid-cols-2 gap-2 mt-4 mb-1">
              <ButtonLink href={LINKS.app} variant="secondary">
                <LogIn size={15} /> Entrar
              </ButtonLink>
              <ButtonLink href={LINKS.demo}>Demonstração</ButtonLink>
            </div>
          </Container>
        </div>
      )}
    </header>
  );
}

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="border-t border-line bg-bg">
      <Container className="py-14 grid md:grid-cols-[1.4fr_1fr_1fr] gap-10">
        <div>
          <GrupoMkLogo size={40} />
          <p className="text-fg-2 text-sm leading-relaxed mt-4 max-w-sm">
            Tecnologia para arenas esportivas. Criadores do Arena Hub, o sistema que organiza a arena do agendamento ao caixa.
          </p>
          <a
            href={LINKS.demo}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-sm italic font-semibold text-mk-500 mt-5 hover:underline"
          >
            Agendar demonstração <ArrowRight size={14} />
          </a>
        </div>

        <div>
          <ArenaHubLogo size={24} />
          <ul className="mt-5 space-y-2.5 text-sm">
            {NAV.slice(0, 4).map((l) => (
              <li key={l.id}>
                <button type="button" onClick={() => scrollTo(l.id)} className="text-fg hover:text-mk-500 transition-colors">{l.label}</button>
              </li>
            ))}
            <li>
              <a href={LINKS.app} target="_blank" rel="noopener noreferrer" className="text-fg hover:text-mk-500 transition-colors">Acessar o sistema</a>
            </li>
          </ul>
        </div>

        <div>
          <p className="mk-eyebrow text-xs text-fg">Contato</p>
          <ul className="mt-5 space-y-2.5 text-sm">
            <li><a href={LINKS.whatsapp} target="_blank" rel="noopener noreferrer" className="text-fg hover:text-mk-500 transition-colors">WhatsApp</a></li>
            <li><a href={`mailto:${LINKS.email}`} className="text-fg hover:text-mk-500 transition-colors">{LINKS.email}</a></li>
            <li><a href={LINKS.instagramUrl} target="_blank" rel="noopener noreferrer" className="text-fg hover:text-mk-500 transition-colors">Instagram {LINKS.instagramHandle}</a></li>
          </ul>
        </div>
      </Container>
      <div className="border-t border-line">
        <Container className="py-6 flex flex-col sm:flex-row gap-2 items-center justify-between text-xs text-fg-2">
          <span>© {year} Grupo MK. Todos os direitos reservados.</span>
          <span>Arena Hub é um produto do Grupo MK.</span>
        </Container>
      </div>
    </footer>
  );
}
