import { useState, useEffect } from 'react';
import { Menu, X, MessageCircle, Sun, Moon } from 'lucide-react';
import Logo from '../Logo';
import { LINKS } from '../../content';
import { useRouter } from '../../router';
import { useTheme } from '../../theme';

const NAV_LINKS = [
  { label: 'Apresentação', path: '/' },
  { label: 'MK Arena', path: '/arenahub' },
  { label: 'MK Core', path: '/mk-core' },
  { label: 'MK Growth', path: '/mk-scale' },
  { label: 'MK Sport Store', path: '/mk-sport-store' },
  { label: 'Sobre nós', path: '/sobre' },
];

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const { path, navigate } = useRouter();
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

        <div className="hidden md:flex items-center gap-6">
          {NAV_LINKS.map((link) => (
            <button
              key={link.path}
              onClick={() => go(link.path)}
              className={`text-sm transition-colors ${path === link.path ? 'text-brand-red' : 'gm-text'}`}
            >
              {link.label}
            </button>
          ))}
        </div>

        <div className="hidden md:flex items-center gap-3">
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
            Falar com a gente
          </a>
        </div>

        <div className="md:hidden flex items-center gap-1">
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
        <div className="md:hidden gm-border px-4 pb-4" style={{ background: 'var(--gm-navbar-bg)', backdropFilter: 'blur(12px)', borderTopWidth: 1 }}>
          <div className="flex flex-col gap-1 pt-2">
            {NAV_LINKS.map((link) => (
              <button
                key={link.path}
                onClick={() => go(link.path)}
                className={`text-left text-sm py-2.5 border-b gm-border-soft transition-colors ${path === link.path ? 'text-brand-red' : 'gm-text'}`}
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
              Falar com a gente
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
