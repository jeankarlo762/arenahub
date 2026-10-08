import { useState, useEffect } from 'react';
import { Menu, X, MessageCircle, Sun, Moon } from 'lucide-react';
import Logo from '../Logo';
import { LINKS } from '../../content';
import { useRouter } from '../../router';
import { useTheme } from '../../theme';

// Home: rolagem suave até a seção. As páginas próprias de cada operação
// (/mk-arena etc.) continuam acessíveis pelos CTAs de cada seção.
const NAV_LINKS = [
  { label: 'Soluções', id: 'ecossistema' },
  { label: 'MK Arena', id: 'mk-arena', page: '/mk-arena' },
  { label: 'MK Core', id: 'mk-core', page: '/mk-core' },
  { label: 'MK Growth', id: 'mk-growth', page: '/mk-growth' },
  { label: 'MK Sport Store', id: 'mk-sport-store', page: '/mk-sport-store' },
  { label: 'Sobre', id: 'sobre' },
  { label: 'Contato', id: 'contato' },
];

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const { path, navigate, goToSection } = useRouter();
  const { theme, toggle } = useTheme();

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', handler, { passive: true });
    return () => window.removeEventListener('scroll', handler);
  }, []);

  function go(next: string) {
    navigate(next);
    setOpen(false);
  }

  function goSection(id: string) {
    goToSection(id);
    setOpen(false);
  }

  return (
    <header
      className="gm-themed fixed top-0 left-0 right-0 z-50 transition-all duration-300 gm-border"
      style={{
        background: scrolled ? 'var(--gm-navbar-bg)' : 'transparent',
        backdropFilter: scrolled ? 'blur(12px)' : 'none',
        borderBottomWidth: scrolled ? 1 : 0,
      }}
    >
      <nav className="max-w-6xl mx-auto px-4 md:px-6 flex items-center justify-between h-16">
        <Logo size="sm" onClick={() => go('/')} />

        <div className="hidden lg:flex items-center gap-5">
          {NAV_LINKS.map((link) => (
            <button
              key={link.id}
              onClick={() => goSection(link.id)}
              className={`text-[13px] transition-colors ${link.page === path ? 'text-brand-red' : 'gm-text'}`}
            >
              {link.label}
            </button>
          ))}
        </div>

        <div className="hidden lg:flex items-center gap-3">
          <button
            onClick={toggle}
            className="gm-text p-2 rounded-full gm-surface transition-colors"
            aria-label={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
            title={theme === 'dark' ? 'Modo claro' : 'Modo escuro'}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <a
            href={LINKS.whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 bg-brand-red text-white font-semibold text-sm px-4 py-2 rounded hover:bg-[#8F0000] transition-colors"
          >
            <MessageCircle size={15} />
            Falar com especialista
          </a>
        </div>

        <div className="lg:hidden flex items-center gap-1">
          <button
            onClick={toggle}
            className="gm-text p-2 rounded-full"
            aria-label={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            className="gm-text p-1"
            onClick={() => setOpen(!open)}
            aria-label={open ? 'Fechar menu' : 'Abrir menu'}
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </nav>

      {open && (
        <div className="lg:hidden gm-border px-4 pb-4 max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain" style={{ background: 'var(--gm-navbar-bg)', backdropFilter: 'blur(12px)', borderTopWidth: 1 }}>
          <div className="flex flex-col gap-1 pt-2">
            {NAV_LINKS.map((link) => (
              <button
                key={link.id}
                onClick={() => goSection(link.id)}
                className={`text-left text-sm py-2.5 border-b gm-border-soft transition-colors ${link.page === path ? 'text-brand-red' : 'gm-text'}`}
              >
                {link.label}
              </button>
            ))}
            <a
              href={LINKS.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center justify-center gap-2 bg-brand-red text-white font-semibold text-sm px-4 py-3 rounded text-center"
              onClick={() => setOpen(false)}
            >
              <MessageCircle size={15} />
              Falar com especialista
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
