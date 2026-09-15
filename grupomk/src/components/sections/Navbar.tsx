import { useState, useEffect } from 'react';
import { Menu, X, MessageCircle } from 'lucide-react';
import Logo from '../Logo';
import { LINKS } from '../../content';
import { useRouter } from '../../router';

const NAV_LINKS = [
  { label: 'Apresentação', path: '/' },
  { label: 'MK Core', path: '/mk-core' },
  { label: 'MK Scale', path: '/mk-scale' },
  { label: 'MK Sport Store', path: '/mk-sport-store' },
  { label: 'Sobre nós', path: '/sobre' },
];

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const { path, navigate } = useRouter();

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
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        scrolled ? 'bg-[#0A0A0A]/90 backdrop-blur-md border-b border-white/8' : 'bg-transparent'
      }`}
    >
      <nav className="max-w-6xl mx-auto px-4 md:px-6 flex items-center justify-between h-16">
        <Logo size="sm" onClick={() => go('/')} />

        <div className="hidden md:flex items-center gap-6">
          {NAV_LINKS.map((link) => (
            <button
              key={link.path}
              onClick={() => go(link.path)}
              className={`text-sm transition-colors ${path === link.path ? 'text-brand-red' : 'text-white hover:text-white'}`}
            >
              {link.label}
            </button>
          ))}
        </div>

        <a
          href={LINKS.whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          className="hidden md:inline-flex items-center gap-2 bg-brand-red text-white font-semibold text-sm px-4 py-2 rounded hover:bg-[#8F0000] transition-colors"
        >
          <MessageCircle size={15} />
          Falar com a gente
        </a>

        <button
          className="md:hidden text-white hover:text-white p-1"
          onClick={() => setOpen(!open)}
          aria-label={open ? 'Fechar menu' : 'Abrir menu'}
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </nav>

      {open && (
        <div className="md:hidden bg-[#0A0A0A]/95 backdrop-blur-md border-t border-white/8 px-4 pb-4">
          <div className="flex flex-col gap-1 pt-2">
            {NAV_LINKS.map((link) => (
              <button
                key={link.path}
                onClick={() => go(link.path)}
                className={`text-left text-sm py-2.5 border-b border-white/5 transition-colors ${path === link.path ? 'text-brand-red' : 'text-white'}`}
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
